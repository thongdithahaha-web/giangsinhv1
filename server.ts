import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { AdminAuthStore } from './src/server/authStore.ts';
import { MusicStore, type SystemMusicState } from './src/server/musicStore.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const dataDir = path.resolve(process.cwd(), 'data');
const authStore = new AdminAuthStore(dataDir);
const musicStore = new MusicStore(dataDir);

// Active SSE subscriber responses for instant music sync across all connected clients
const sseClients = new Set<Response>();

function broadcastMusicState(state: SystemMusicState): void {
  const payload = `data: ${JSON.stringify(state)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Lightweight per-IP login failure rate limiter (prevents brute force without external deps)
const loginFailures = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 12;

function getClientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isLoginRateLimited(key: string): boolean {
  const entry = loginFailures.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    loginFailures.delete(key);
    return false;
  }
  return entry.count >= LOGIN_MAX_FAILURES;
}

function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = loginFailures.get(key);
  if (!entry || now > entry.resetAt) {
    loginFailures.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearLoginFailure(key: string): void {
  loginFailures.delete(key);
}

function safeDecodeHeader(val: string | string[] | undefined): string {
  const raw = Array.isArray(val) ? val[0] : val;
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = authStore.verifyBearerHeader(req.header('authorization'));
  if (!session) {
    res.status(401).json({ error: 'Phiên đăng nhập quản trị không hợp lệ hoặc đã hết hạn.' });
    return;
  }
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // JSON parser for auth and config endpoints (raw audio upload mounts its own express.raw parser)
  app.use('/api', (req, res, next) => {
    if (req.path === '/admin/music/upload') {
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

    sseClients.add(res);
    res.write(`data: ${JSON.stringify(musicStore.getState())}\n\n`);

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

  app.post(
    '/api/admin/music/upload',
    requireAdmin,
    express.raw({
      type: ['audio/*', 'application/octet-stream'],
      limit: '16mb',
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

  // Catch oversized raw audio payload errors cleanly as JSON
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (
      err &&
      typeof err === 'object' &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      res.status(413).json({ error: 'Tệp nhạc vượt quá giới hạn dung lượng 15MB.' });
      return;
    }
    next(err);
  });

  // ---- Frontend Serving (Vite Dev Middleware vs Production Static Dist) ----

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Christmas Tree 3D server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
