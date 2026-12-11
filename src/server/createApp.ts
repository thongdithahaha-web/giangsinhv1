import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import { AdminAuthStore, resolveRuntimeDataDir } from './authStore.js';
import { MusicStore, type SystemMusicState } from './musicStore.js';

function safeDecodeHeader(val: string | string[] | undefined): string {
  const raw = Array.isArray(val) ? val[0] : val;
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function createApiApp(customDataDir?: string): Express {
  const dataDir = resolveRuntimeDataDir(customDataDir);
  const authStore = new AdminAuthStore(dataDir);
  const musicStore = new MusicStore(dataDir);

  const sseClients = new Set<Response>();
  const broadcastMusicState = (state: SystemMusicState): void => {
    const payload = `data: ${JSON.stringify(state)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  // Lightweight per-IP login failure rate limiter
  const loginFailures = new Map<string, { count: number; resetAt: number }>();
  const LOGIN_WINDOW_MS = 10 * 60 * 1000;
  const LOGIN_MAX_FAILURES = 12;

  const getClientKey = (req: Request): string =>
    req.ip || req.socket?.remoteAddress || 'unknown';

  const isLoginRateLimited = (key: string): boolean => {
    const entry = loginFailures.get(key);
    if (!entry) return false;
    if (Date.now() > entry.resetAt) {
      loginFailures.delete(key);
      return false;
    }
    return entry.count >= LOGIN_MAX_FAILURES;
  };

  const recordLoginFailure = (key: string): void => {
    const now = Date.now();
    const entry = loginFailures.get(key);
    if (!entry || now > entry.resetAt) {
      loginFailures.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    } else {
      entry.count += 1;
    }
  };

  const clearLoginFailure = (key: string): void => {
    loginFailures.delete(key);
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
    const session = authStore.verifyBearerHeader(req.header('authorization'));
    if (!session) {
      res.status(401).json({ error: 'Phiên đăng nhập quản trị không hợp lệ hoặc đã hết hạn.' });
      return;
    }
    next();
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const rawUploadPaths = new Set(['/admin/music/upload', '/admin/music/upload-chunk']);
  app.use('/api', (req, res, next) => {
    if (rawUploadPaths.has(req.path)) {
      next();
      return;
    }
    express.json({ limit: '1mb' })(req, res, next);
  });

  // ---- Public Music Endpoints ----

  app.get('/api/music/state', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(musicStore.getState());
  });

  app.get('/api/music/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const initialPayload = `retry: 8000\ndata: ${JSON.stringify(musicStore.getState())}\n\n`;
    res.write(initialPayload);

    // On Vercel Serverless, close cleanly after delivering current state so functions never hit execution timeouts
    if (process.env.VERCEL === '1' || process.env.VERCEL === 'true' || Boolean(process.env.VERCEL_ENV)) {
      res.end();
      return;
    }

    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.get('/api/music/audio/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const record = musicStore.getTrackFile(id);
    if (!record) {
      res.status(404).json({ error: 'Không tìm thấy tệp nhạc.' });
      return;
    }

    const stat = fs.statSync(record.filePath);
    const fileSize = stat.size;
    const rangeHeader = req.headers.range;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Content-Type', record.track.mimeType);

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = Number.parseInt(startStr, 10);
      const end = endStr ? Number.parseInt(endStr, 10) : fileSize - 1;

      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start > end || end >= fileSize) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', String(chunkSize));
      fs.createReadStream(record.filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(fileSize));
    fs.createReadStream(record.filePath).pipe(res);
  });

  // ---- Admin Auth Endpoints ----

  app.get('/api/admin/status', (req, res) => {
    const session = authStore.verifyBearerHeader(req.header('authorization'));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      setupRequired: authStore.isSetupRequired(),
      defaultUsername: authStore.getDefaultUsername(),
      authenticated: session !== null,
      username: session?.username ?? null,
    });
  });

  app.post('/api/admin/setup', async (req, res) => {
    const body = (req.body || {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const result = await authStore.claimInitialAdmin(username, password);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ token: result.token, username: result.username });
  });

  app.post('/api/admin/login', async (req, res) => {
    const clientKey = getClientKey(req);
    if (isLoginRateLimited(clientKey)) {
      res.status(429).json({
        error: 'Quá nhiều lần đăng nhập thất bại. Vui lòng thử lại sau vài phút.',
      });
      return;
    }

    const body = (req.body || {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const result = await authStore.verifyLogin(username, password);
    if (!result.ok) {
      recordLoginFailure(clientKey);
      res.status(401).json({ error: result.error });
      return;
    }

    clearLoginFailure(clientKey);
    res.json({ token: result.token, username: result.username });
  });

  app.post('/api/admin/logout', (req, res) => {
    authStore.revokeBearerHeader(req.header('authorization'));
    res.json({ ok: true });
  });

  // ---- Protected Admin Music Management Endpoints ----

  // Single-shot upload for smaller files
  app.post(
    '/api/admin/music/upload',
    requireAdmin,
    express.raw({
      type: ['audio/*', 'video/mp4', 'application/octet-stream'],
      limit: '64mb',
    }),
    (req, res) => {
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const originalName = safeDecodeHeader(req.headers['x-file-name']);
      const title = safeDecodeHeader(req.headers['x-track-title']);
      const activateHeader = safeDecodeHeader(req.headers['x-activate-now']);
      const activateNow = activateHeader !== 'false';

      const result = musicStore.saveUploadedTrack({
        buffer,
        contentType: req.header('content-type') || undefined,
        originalName,
        title,
        activateNow,
      });

      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      broadcastMusicState(result.state);
      res.status(201).json({ track: result.track, state: result.state });
    },
  );

  // Chunked upload (<=3MB per chunk) so large 30-60MB audio files work reliably over Cloud Run & Vercel
  app.post(
    '/api/admin/music/upload-chunk',
    requireAdmin,
    express.raw({
      type: ['audio/*', 'video/mp4', 'application/octet-stream'],
      limit: '4mb',
    }),
    (req, res) => {
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const uploadId = safeDecodeHeader(req.headers['x-upload-id']);
      const chunkIndex = Number.parseInt(safeDecodeHeader(req.headers['x-chunk-index']), 10);

      const result = musicStore.saveUploadChunk({ uploadId, chunkIndex, buffer });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ ok: true, chunkIndex });
    },
  );

  app.post('/api/admin/music/upload-complete', requireAdmin, (req, res) => {
    const body = (req.body || {}) as {
      uploadId?: unknown;
      totalChunks?: unknown;
      contentType?: unknown;
      originalName?: unknown;
      title?: unknown;
      activateNow?: unknown;
    };

    const result = musicStore.finalizeChunkedUpload({
      uploadId: typeof body.uploadId === 'string' ? body.uploadId : '',
      totalChunks: typeof body.totalChunks === 'number' ? body.totalChunks : 0,
      contentType: typeof body.contentType === 'string' ? body.contentType : undefined,
      originalName: typeof body.originalName === 'string' ? body.originalName : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      activateNow: body.activateNow !== false,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    broadcastMusicState(result.state);
    res.status(201).json({ track: result.track, state: result.state });
  });

  // External direct audio URL registration (ideal for Vercel serverless & direct cloud uploads)
  app.post('/api/admin/music/url', requireAdmin, (req, res) => {
    const body = (req.body || {}) as {
      url?: unknown;
      title?: unknown;
      activateNow?: unknown;
      sizeBytes?: unknown;
      mimeType?: unknown;
      provider?: unknown;
    };

    const provider =
      body.provider === 'kappa' || body.provider === 'tmpfiles' || body.provider === 'url'
        ? body.provider
        : undefined;

    const result = musicStore.saveExternalUrlTrack({
      url: typeof body.url === 'string' ? body.url : '',
      title: typeof body.title === 'string' ? body.title : undefined,
      activateNow: body.activateNow !== false,
      sizeBytes: typeof body.sizeBytes === 'number' ? body.sizeBytes : undefined,
      mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
      provider,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    broadcastMusicState(result.state);
    res.status(201).json({ track: result.track, state: result.state });
  });

  app.patch('/api/admin/music/config', requireAdmin, (req, res) => {
    const body = (req.body || {}) as {
      mode?: unknown;
      activeTrackId?: unknown;
      volume?: unknown;
      loop?: unknown;
    };

    const patch: {
      mode?: 'synth' | 'custom';
      activeTrackId?: string | null;
      volume?: number;
      loop?: boolean;
    } = {};

    if (body.mode === 'synth' || body.mode === 'custom') {
      patch.mode = body.mode;
    }
    if (body.activeTrackId === null || typeof body.activeTrackId === 'string') {
      patch.activeTrackId = body.activeTrackId;
    }
    if (typeof body.volume === 'number' && Number.isFinite(body.volume)) {
      patch.volume = body.volume;
    }
    if (typeof body.loop === 'boolean') {
      patch.loop = body.loop;
    }

    const result = musicStore.updateConfig(patch);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    broadcastMusicState(result.state);
    res.json({ state: result.state });
  });

  app.delete('/api/admin/music/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const result = musicStore.deleteTrack(id);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    broadcastMusicState(result.state);
    res.json({ state: result.state });
  });

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (
      err &&
      typeof err === 'object' &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      res.status(413).json({ error: 'Tệp nhạc vượt quá giới hạn dung lượng 60MB.' });
      return;
    }
    next(err);
  });

  return app;
}
