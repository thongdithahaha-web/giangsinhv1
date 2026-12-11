import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Music,
  Radio,
  Repeat,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { AdminStatusResponse, MusicTrackMeta, SystemMusicState } from '../types/music';

interface AdminPageProps {
  systemMusic: SystemMusicState;
  adminToken: string | null;
  adminUsername: string | null;
  onAuthChange: (token: string | null, username: string | null) => void;
  onMusicStateChange: (nextState: SystemMusicState) => void;
  onBackToTree: () => void;
}

const MAX_UPLOAD_BYTES = 60 * 1024 * 1024; // 60 MB
const CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB chunks (safe on Cloud Run & Vercel)

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return 'Trực tuyến';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTime(iso: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function resolveTrackAudioSrc(track: MusicTrackMeta, version: number): string {
  if (track.source === 'url' && track.externalUrl) {
    return track.externalUrl;
  }
  return `/api/music/audio/${encodeURIComponent(track.id)}?v=${version}`;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  systemMusic,
  adminToken,
  adminUsername,
  onAuthChange,
  onMusicStateChange,
  onBackToTree,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [statusLoading, setStatusLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [username, setUsername] = useState('lekimlam');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Music upload & URL state
  const [uploadTab, setUploadTab] = useState<'file' | 'url'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [trackTitle, setTrackTitle] = useState('');
  const [activateImmediately, setActivateImmediately] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [savingConfig, setSavingConfig] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [volumeDraft, setVolumeDraft] = useState(Math.round(systemMusic.volume * 100));
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );

  useEffect(() => {
    setVolumeDraft(Math.round(systemMusic.volume * 100));
  }, [systemMusic.volume]);

  const fetchAdminStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch('/api/admin/status', { headers });
      const data = await parseJsonSafe<AdminStatusResponse>(res);
      if (!res.ok || !data) throw new Error('status_failed');
      setSetupRequired(data.setupRequired);
      setUsername((prev) => prev || data.defaultUsername || 'lekimlam');
      if (adminToken && !data.authenticated) {
        onAuthChange(null, null);
      } else if (data.authenticated && data.username && !adminUsername) {
        onAuthChange(adminToken, data.username);
      }
    } catch {
      setAuthError('Không thể kết nối máy chủ quản trị.');
    } finally {
      setStatusLoading(false);
    }
  }, [adminToken, adminUsername, onAuthChange]);

  useEffect(() => {
    void fetchAdminStatus();
  }, [fetchAdminStatus]);

  const showNotice = useCallback((kind: 'success' | 'error', message: string) => {
    setFeedback({ kind, message });
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (setupRequired && password !== confirmPassword) {
      setAuthError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = setupRequired ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await parseJsonSafe<{ token?: string; username?: string; error?: string }>(res);
      if (!res.ok || !data?.token) {
        setAuthError(data?.error || `Đăng nhập thất bại (HTTP ${res.status}).`);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setSetupRequired(false);
      onAuthChange(data.token, data.username || username.trim());
    } catch {
      setAuthError('Lỗi kết nối khi xác thực quản trị.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // Ignore network errors during logout
      }
    }
    onAuthChange(null, null);
    setFeedback(null);
  };

  const patchMusicConfig = async (patch: {
    mode?: 'synth' | 'custom';
    activeTrackId?: string | null;
    volume?: number;
    loop?: boolean;
  }) => {
    if (!adminToken) return;
    setSavingConfig(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/music/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await parseJsonSafe<{ state?: SystemMusicState; error?: string }>(res);
      if (res.status === 401) {
        onAuthChange(null, null);
        setAuthError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
        return;
      }
      if (!res.ok || !data?.state) {
        showNotice('error', data?.error || `Không thể cập nhật cấu hình nhạc (HTTP ${res.status}).`);
        return;
      }
      onMusicStateChange(data.state);
      showNotice('success', 'Đã đồng bộ cài đặt nhạc ngay tới toàn bộ hệ thống.');
    } catch {
      showNotice('error', 'Lỗi kết nối khi cập nhật nhạc hệ thống.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleUploadTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !selectedFile) return;

    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      showNotice(
        'error',
        `Tệp nhạc (${formatFileSize(selectedFile.size)}) vượt quá giới hạn 60 MB. Hãy dùng tệp nhỏ hơn hoặc tab Link nhạc trực tuyến.`,
      );
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setFeedback(null);

    try {
      // Split any file > 2MB into sequential 2MB chunks so large M4A/MP3 files succeed on Cloud Run & Vercel
      if (selectedFile.size <= CHUNK_SIZE_BYTES) {
        const res = await fetch('/api/admin/music/upload', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': selectedFile.type || 'application/octet-stream',
            'X-File-Name': encodeURIComponent(selectedFile.name),
            'X-Track-Title': encodeURIComponent(trackTitle.trim()),
            'X-Activate-Now': activateImmediately ? 'true' : 'false',
          },
          body: selectedFile,
        });
        const data = await parseJsonSafe<{ state?: SystemMusicState; error?: string }>(res);
        if (res.status === 401) {
          onAuthChange(null, null);
          setAuthError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
          return;
        }
        if (!res.ok || !data?.state) {
          showNotice('error', data?.error || `Tải tệp nhạc thất bại (HTTP ${res.status}).`);
          return;
        }
        setUploadProgress(100);
        onMusicStateChange(data.state);
      } else {
        const uploadId = `up_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        const totalChunks = Math.ceil(selectedFile.size / CHUNK_SIZE_BYTES);

        for (let idx = 0; idx < totalChunks; idx++) {
          const start = idx * CHUNK_SIZE_BYTES;
          const end = Math.min(selectedFile.size, start + CHUNK_SIZE_BYTES);
          const slice = selectedFile.slice(start, end);

          const chunkRes = await fetch('/api/admin/music/upload-chunk', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${adminToken}`,
              'Content-Type': 'application/octet-stream',
              'X-Upload-Id': uploadId,
              'X-Chunk-Index': String(idx),
            },
            body: slice,
          });
          const chunkData = await parseJsonSafe<{ ok?: boolean; error?: string }>(chunkRes);
          if (chunkRes.status === 401) {
            onAuthChange(null, null);
            setAuthError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
            return;
          }
          if (!chunkRes.ok) {
            showNotice(
              'error',
              chunkData?.error || `Lỗi khi gửi phần ${idx + 1}/${totalChunks} (HTTP ${chunkRes.status}).`,
            );
            return;
          }
          setUploadProgress(Math.round(((idx + 1) / (totalChunks + 1)) * 100));
        }

        const completeRes = await fetch('/api/admin/music/upload-complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            uploadId,
            totalChunks,
            contentType: selectedFile.type || undefined,
            originalName: selectedFile.name,
            title: trackTitle.trim(),
            activateNow: activateImmediately,
          }),
        });
        const completeData = await parseJsonSafe<{ state?: SystemMusicState; error?: string }>(
          completeRes,
        );
        if (completeRes.status === 401) {
          onAuthChange(null, null);
          setAuthError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
          return;
        }
        if (!completeRes.ok || !completeData?.state) {
          showNotice(
            'error',
            completeData?.error || `Không thể ghép tệp nhạc trên máy chủ (HTTP ${completeRes.status}).`,
          );
          return;
        }
        setUploadProgress(100);
        onMusicStateChange(completeData.state);
      }

      setSelectedFile(null);
      setTrackTitle('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      showNotice(
        'success',
        activateImmediately
          ? 'Đã tải bài nhạc lên và đồng bộ phát ngay cho toàn hệ thống.'
          : 'Đã lưu bài nhạc mới vào thư viện hệ thống.',
      );
    } catch {
      showNotice(
        'error',
        'Kết nối tải tệp bị gián đoạn. Vui lòng thử lại hoặc dùng tab Link nhạc trực tuyến (URL).',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleAddExternalUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !externalUrl.trim()) return;
    setUploading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/music/url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          url: externalUrl.trim(),
          title: trackTitle.trim(),
          activateNow: activateImmediately,
        }),
      });
      const data = await parseJsonSafe<{ state?: SystemMusicState; error?: string }>(res);
      if (res.status === 401) {
        onAuthChange(null, null);
        setAuthError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
        return;
      }
      if (!res.ok || !data?.state) {
        showNotice('error', data?.error || `Không thể thêm link nhạc (HTTP ${res.status}).`);
        return;
      }
      onMusicStateChange(data.state);
      setExternalUrl('');
      setTrackTitle('');
      showNotice(
        'success',
        activateImmediately
          ? 'Đã lưu link nhạc và đồng bộ phát ngay cho toàn hệ thống.'
          : 'Đã thêm link nhạc vào thư viện.',
      );
    } catch {
      showNotice('error', 'Không thể kết nối máy chủ để lưu link nhạc.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteTrack = async (trackId: string) => {
    if (!adminToken) return;
    setDeletingId(trackId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/music/${encodeURIComponent(trackId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await parseJsonSafe<{ state?: SystemMusicState; error?: string }>(res);
      if (res.status === 401) {
        onAuthChange(null, null);
        return;
      }
      if (!res.ok || !data?.state) {
        showNotice('error', data?.error || 'Không thể xóa bài nhạc.');
        return;
      }
      onMusicStateChange(data.state);
      showNotice('success', 'Đã xóa bài nhạc và cập nhật lại trạng thái hệ thống.');
    } catch {
      showNotice('error', 'Lỗi kết nối khi xóa bài nhạc.');
    } finally {
      setDeletingId(null);
    }
  };

  const activeTrack =
    systemMusic.mode === 'custom'
      ? systemMusic.tracks.find((t) => t.id === systemMusic.activeTrackId) ?? null
      : null;

  return (
    <div className="h-screen overflow-y-auto bg-[#080c14] text-slate-100">
      {/* Compact SaaS Topbar */}
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-[#0b111d]/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToTree}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-200 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Cây thông 3D</span>
            </button>
            <div className="hidden h-4 w-px bg-slate-800 sm:block" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-100">
                Quản trị nhạc hệ thống
              </p>
              <p className="truncate text-xs text-slate-400">/admin</p>
            </div>
          </div>

          {adminToken && (
            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden text-xs text-slate-400 sm:inline">
                Quản trị viên:{' '}
                <strong className="font-semibold text-slate-200">
                  {adminUsername || 'lekimlam'}
                </strong>
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/50 hover:text-rose-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8">
        {statusLoading ? (
          <div className="mx-auto max-w-md rounded-xl border border-slate-800 bg-[#0d1422] p-8 text-center text-sm text-slate-400">
            Đang kiểm tra trạng thái quản trị...
          </div>
        ) : !adminToken ? (
          <div className="mx-auto max-w-md rounded-xl border border-slate-800 bg-[#0d1422] p-6 shadow-xl sm:p-7">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300">
                {setupRequired ? <KeyRound className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
              </div>
              <div>
                <h1 className="text-base font-semibold text-slate-100">
                  {setupRequired ? 'Thiết lập mật khẩu Admin lần đầu' : 'Đăng nhập Quản trị'}
                </h1>
                <p className="text-xs text-slate-400">
                  {setupRequired
                    ? 'Tạo mật khẩu quản trị được băm an toàn trên máy chủ.'
                    : 'Xác thực để điều chỉnh và đồng bộ nhạc cho cây thông Noel.'}
                </p>
              </div>
            </div>

            {setupRequired && (
              <div className="mt-4 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200/95">
                Nhập tài khoản <strong className="font-semibold">lekimlam</strong> và mật khẩu quản trị bạn muốn đặt (hoặc cấu hình biến môi trường <code className="font-mono">ADMIN_PASSWORD</code> trong phần Secrets / Vercel Environment Variables).
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="admin-username" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Tên đăng nhập
                </label>
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-700 bg-[#080d17] px-3 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Mật khẩu
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete={setupRequired ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-700 bg-[#080d17] px-3 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {setupRequired && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="mb-1.5 block text-xs font-medium text-slate-300"
                  >
                    Xác nhận mật khẩu
                  </label>
                  <input
                    id="admin-password-confirm"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-700 bg-[#080d17] px-3 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {authSubmitting
                    ? 'Đang xử lý...'
                    : setupRequired
                      ? 'Lưu tài khoản & vào quản trị'
                      : 'Đăng nhập'}
                </span>
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {feedback && (
              <div
                role="status"
                aria-live="polite"
                className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                  feedback.kind === 'success'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                }`}
              >
                <span>{feedback.message}</span>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="text-xs opacity-75 hover:opacity-100"
                >
                  Đóng
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left 7 cols: Active System Music Settings */}
              <section className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 lg:col-span-7">
                <div className="flex items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-100">
                      Cấu hình nhạc hệ thống hiện tại
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Mọi thay đổi sẽ tự động đồng bộ tức thì sang trang cây thông 3D đang mở.
                    </p>
                  </div>
                  <span className="flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 shrink-0">
                    <Radio className="h-3.5 w-3.5" />
                    <span>Đồng bộ trực tiếp</span>
                  </span>
                </div>

                <div className="mt-4 rounded-lg border border-slate-800 bg-[#080d17] p-4">
                  <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Nguồn phát đang chọn
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-base font-semibold text-amber-200">
                        {activeTrack
                          ? activeTrack.title
                          : 'Hộp nhạc Giáng Sinh mặc định (Synth)'}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                        {activeTrack
                          ? activeTrack.source === 'url'
                            ? 'Link nhạc trực tuyến (URL)'
                            : `${activeTrack.mimeType} · ${formatFileSize(activeTrack.sizeBytes)}`
                          : 'Jingle Bells & We Wish You a Merry Christmas'}
                      </div>
                    </div>
                    {systemMusic.mode === 'custom' && (
                      <button
                        type="button"
                        disabled={savingConfig}
                        onClick={() => void patchMusicConfig({ mode: 'synth' })}
                        className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-200 shrink-0"
                      >
                        Dùng nhạc mặc định
                      </button>
                    )}
                  </div>

                  {activeTrack && (
                    <div className="mt-3.5">
                      <audio
                        key={`${activeTrack.id}-${systemMusic.version}`}
                        controls
                        src={resolveTrackAudioSrc(activeTrack, systemMusic.version)}
                        className="h-9 w-full"
                      />
                    </div>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-[#080d17] p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor="system-volume"
                        className="flex items-center gap-1.5 font-medium text-slate-300"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                        <span>Âm lượng hệ thống</span>
                      </label>
                      <span className="font-semibold text-amber-200 tabular-nums">
                        {volumeDraft}%
                      </span>
                    </div>
                    <input
                      id="system-volume"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={volumeDraft}
                      onChange={(e) => setVolumeDraft(Number(e.target.value))}
                      onMouseUp={() => void patchMusicConfig({ volume: volumeDraft / 100 })}
                      onTouchEnd={() => void patchMusicConfig({ volume: volumeDraft / 100 })}
                      onKeyUp={() => void patchMusicConfig({ volume: volumeDraft / 100 })}
                      className="mt-3 w-full accent-amber-400"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#080d17] p-3.5">
                    <div className="flex items-center gap-2">
                      <Repeat className="h-4 w-4 text-amber-300" />
                      <div>
                        <div className="text-xs font-medium text-slate-200">Lặp lại bài hát</div>
                        <div className="text-[11px] text-slate-400">
                          {systemMusic.loop ? 'Tự động phát lặp vô hạn' : 'Phát một lần rồi dừng'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={systemMusic.loop}
                      disabled={savingConfig}
                      onClick={() => void patchMusicConfig({ loop: !systemMusic.loop })}
                      className={`relative h-6 w-11 rounded-full transition-colors ${
                        systemMusic.loop ? 'bg-emerald-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                          systemMusic.loop ? 'translate-x-5.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </section>

              {/* Right 5 cols: Upload Audio File (Chunked up to 60MB) OR Direct URL */}
              <section className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 lg:col-span-5">
                <div className="border-b border-slate-800/80 pb-3.5">
                  <h2 className="text-sm font-semibold text-slate-100">Thêm nhạc cho hệ thống</h2>
                  <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-lg bg-[#080d17] p-1">
                    <button
                      type="button"
                      onClick={() => setUploadTab('file')}
                      className={`flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${
                        uploadTab === 'file'
                          ? 'bg-slate-800 text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Tệp máy tính</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadTab('url')}
                      className={`flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${
                        uploadTab === 'url'
                          ? 'bg-slate-800 text-amber-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Link trực tuyến</span>
                    </button>
                  </div>
                </div>

                {uploadTab === 'file' ? (
                  <form key="upload-file-form" onSubmit={handleUploadTrack} className="mt-4 space-y-4">
                    <div>
                      <label
                        htmlFor="audio-file-input"
                        className="mb-1.5 block text-xs font-medium text-slate-300"
                      >
                        Chọn tệp âm thanh (MP3, WAV, M4A, OGG, FLAC · tối đa 60 MB)
                      </label>
                      <input
                        key="audio-file-input"
                        ref={fileInputRef}
                        id="audio-file-input"
                        type="file"
                        accept="audio/*,.mp3,.wav,.ogg,.m4a,.mp4,.aac,.flac,.webm"
                        required
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          setSelectedFile(file);
                          if (file && !trackTitle) {
                            setTrackTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 80));
                          }
                        }}
                        className="block w-full rounded-lg border border-slate-700 bg-[#080d17] px-3 py-2 text-xs text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-100 hover:file:bg-slate-700"
                      />
                      {selectedFile && (
                        <p className="mt-1.5 text-xs text-slate-400 tabular-nums">
                          Đã chọn: {selectedFile.name} ({formatFileSize(selectedFile.size)})
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="track-title-input"
                        className="mb-1.5 block text-xs font-medium text-slate-300"
                      >
                        Tên hiển thị bài nhạc
                      </label>
                      <input
                        id="track-title-input"
                        type="text"
                        maxLength={80}
                        placeholder="VD: Nhạc Giáng Sinh Remix"
                        value={trackTitle}
                        onChange={(e) => setTrackTitle(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-700 bg-[#080d17] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={activateImmediately}
                        onChange={(e) => setActivateImmediately(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-600 accent-amber-400"
                      />
                      <span>Đặt làm nhạc hệ thống & đồng bộ ngay sau khi tải lên</span>
                    </label>

                    {uploading && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-amber-200 tabular-nums">
                          <span>Đang tải lên từng phần...</span>
                          <span>{uploadProgress}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full bg-amber-400 transition-all duration-200"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={!selectedFile || uploading}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                    >
                      <Upload className="h-4 w-4" />
                      <span>
                        {uploading ? `Đang tải (${uploadProgress}%)...` : 'Tải lên & đồng bộ'}
                      </span>
                    </button>
                  </form>
                ) : (
                  <form key="upload-url-form" onSubmit={handleAddExternalUrl} className="mt-4 space-y-4">
                    <div>
                      <label
                        htmlFor="audio-url-input"
                        className="mb-1.5 block text-xs font-medium text-slate-300"
                      >
                        Đường dẫn tệp âm thanh trực tuyến (HTTPS MP3/M4A/OGG)
                      </label>
                      <input
                        key="audio-url-input"
                        id="audio-url-input"
                        type="url"
                        required
                        placeholder="https://example.com/christmas-remix.mp3"
                        value={externalUrl}
                        onChange={(e) => setExternalUrl(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-700 bg-[#080d17] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="url-title-input"
                        className="mb-1.5 block text-xs font-medium text-slate-300"
                      >
                        Tên hiển thị bài nhạc
                      </label>
                      <input
                        id="url-title-input"
                        type="text"
                        maxLength={80}
                        placeholder="VD: Last Christmas"
                        value={trackTitle}
                        onChange={(e) => setTrackTitle(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-700 bg-[#080d17] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={activateImmediately}
                        onChange={(e) => setActivateImmediately(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-600 accent-amber-400"
                      />
                      <span>Đặt làm nhạc hệ thống & đồng bộ ngay</span>
                    </label>

                    <button
                      type="submit"
                      disabled={!externalUrl.trim() || uploading}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                    >
                      <Link2 className="h-4 w-4" />
                      <span>{uploading ? 'Đang lưu...' : 'Lưu link & đồng bộ'}</span>
                    </button>
                  </form>
                )}
              </section>
            </div>

            {/* Bottom Section: Track Library Table */}
            <section className="rounded-xl border border-slate-800 bg-[#0d1422] p-5">
              <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Thư viện nhạc đã tải lên
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                    {systemMusic.tracks.length} bài nhạc · Cập nhật lần cuối:{' '}
                    {formatTime(systemMusic.updatedAt)}
                  </p>
                </div>
              </div>

              {systemMusic.tracks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <Music className="h-8 w-8 text-slate-600" />
                  <p className="mt-3 text-sm font-medium text-slate-300">
                    Chưa có bài nhạc tùy chỉnh nào
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Tải lên một tệp âm thanh (tối đa 60 MB) hoặc dán đường dẫn nhạc trực tuyến ở trên.
                  </p>
                </div>
              ) : (
                <div className="mt-3 divide-y divide-slate-800/80">
                  {systemMusic.tracks.map((track) => {
                    const isActive =
                      systemMusic.mode === 'custom' && systemMusic.activeTrackId === track.id;
                    return (
                      <div
                        key={track.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-slate-100">
                              {track.title}
                            </span>
                            {isActive && (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 shrink-0">
                                <Check className="h-3 w-3" />
                                Đang phát
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                            {formatFileSize(track.sizeBytes)} · Thêm lúc {formatTime(track.uploadedAt)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!isActive && (
                            <button
                              type="button"
                              disabled={savingConfig}
                              onClick={() =>
                                void patchMusicConfig({ mode: 'custom', activeTrackId: track.id })
                              }
                              className="h-8 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/25"
                            >
                              Phát ngay
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={deletingId === track.id}
                            onClick={() => void handleDeleteTrack(track.id)}
                            aria-label={`Xóa bài nhạc ${track.title}`}
                            className="flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-300 transition-colors hover:border-rose-500/50 hover:text-rose-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
