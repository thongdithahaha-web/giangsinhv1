import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface SavedAdminCredential {
  username: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

interface SessionRecord {
  username: string;
  expiresAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function resolveRuntimeDataDir(customDir?: string): string {
  if (customDir) return path.resolve(customDir);
  const tmpDataDir = path.join(os.tmpdir(), 'christmas-tree-3d-data');
  // Vercel Serverless filesystem (/var/task) is read-only; use os.tmpdir() when deployed on Vercel/Lambda
  if (
    process.env.VERCEL === '1' ||
    process.env.VERCEL === 'true' ||
    Boolean(process.env.VERCEL_ENV) ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
  ) {
    return tmpDataDir;
  }
  const localDir = path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    return tmpDataDir;
  }
}

function hashPasswordScrypt(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) reject(err);
      else resolve(derived.toString('hex'));
    });
  });
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export class AdminAuthStore {
  private readonly authFilePath: string;
  private readonly secretFilePath: string;
  private readonly revokedTokens = new Set<string>();
  private readonly envUsername: string;
  private readonly envPassword: string;
  private readonly envSessionSecret: string;
  private cachedFallbackSecret: string | null = null;

  constructor(
    dataDir?: string,
    env: { username?: string; password?: string; sessionSecret?: string } = {
      username: process.env.ADMIN_USERNAME,
      password: process.env.ADMIN_PASSWORD,
      sessionSecret: process.env.ADMIN_SESSION_SECRET,
    },
  ) {
    const resolvedDir = resolveRuntimeDataDir(dataDir);
    fs.mkdirSync(resolvedDir, { recursive: true });
    this.authFilePath = path.resolve(resolvedDir, 'admin-auth.json');
    this.secretFilePath = path.resolve(resolvedDir, 'session-secret.key');
    this.envUsername = (env.username || 'lekimlam').trim();
    this.envPassword = (env.password || '').trim();
    this.envSessionSecret = (env.sessionSecret || '').trim();
  }

  private getSigningKey(): Buffer {
    // Deterministic across Vercel serverless instances when ADMIN_SESSION_SECRET or ADMIN_PASSWORD is set
    if (this.envSessionSecret.length > 0) {
      return crypto.createHash('sha256').update(`session-secret:${this.envSessionSecret}`).digest();
    }
    if (this.envPassword.length > 0) {
      return crypto
        .createHash('sha256')
        .update(`admin-session:${this.envUsername}:${this.envPassword}`)
        .digest();
    }
    const claimed = this.readClaimedCredential();
    if (claimed) {
      return crypto
        .createHash('sha256')
        .update(`claimed-session:${claimed.username}:${claimed.hash}`)
        .digest();
    }
    if (!this.cachedFallbackSecret) {
      try {
        if (fs.existsSync(this.secretFilePath)) {
          this.cachedFallbackSecret = fs.readFileSync(this.secretFilePath, 'utf8').trim();
        } else {
          this.cachedFallbackSecret = crypto.randomBytes(32).toString('hex');
          fs.writeFileSync(this.secretFilePath, this.cachedFallbackSecret, 'utf8');
        }
      } catch {
        this.cachedFallbackSecret = crypto.randomBytes(32).toString('hex');
      }
    }
    return crypto.createHash('sha256').update(this.cachedFallbackSecret).digest();
  }

  private readClaimedCredential(): SavedAdminCredential | null {
    try {
      if (!fs.existsSync(this.authFilePath)) return null;
      const parsed = JSON.parse(fs.readFileSync(this.authFilePath, 'utf8')) as Partial<SavedAdminCredential>;
      if (
        typeof parsed.username === 'string' &&
        typeof parsed.salt === 'string' &&
        typeof parsed.hash === 'string'
      ) {
        return {
          username: parsed.username,
          salt: parsed.salt,
          hash: parsed.hash,
          claimedAt: parsed.claimedAt || '',
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  public isSetupRequired(): boolean {
    if (this.envPassword.length > 0) return false;
    return this.readClaimedCredential() === null;
  }

  public getDefaultUsername(): string {
    const claimed = this.readClaimedCredential();
    if (this.envPassword.length > 0) return this.envUsername;
    return claimed?.username || this.envUsername;
  }

  public async claimInitialAdmin(
    username: string,
    password: string,
  ): Promise<{ ok: true; token: string; username: string } | { ok: false; error: string }> {
    if (!this.isSetupRequired()) {
      return { ok: false, error: 'Tài khoản quản trị đã được thiết lập trước đó.' };
    }
    const cleanUser = username.trim();
    if (cleanUser.length < 3 || cleanUser.length > 40) {
      return { ok: false, error: 'Tên đăng nhập cần từ 3 đến 40 ký tự.' };
    }
    if (password.length < 6 || password.length > 128) {
      return { ok: false, error: 'Mật khẩu cần từ 6 đến 128 ký tự.' };
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await hashPasswordScrypt(password, salt);
    const payload: SavedAdminCredential = {
      username: cleanUser,
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };

    try {
      fs.writeFileSync(this.authFilePath, JSON.stringify(payload, null, 2), {
        encoding: 'utf8',
        flag: 'wx',
      });
    } catch {
      return { ok: false, error: 'Tài khoản quản trị đã được thiết lập trước đó.' };
    }

    const token = this.createSession(cleanUser);
    return { ok: true, token, username: cleanUser };
  }

  public async verifyLogin(
    username: string,
    password: string,
  ): Promise<{ ok: true; token: string; username: string } | { ok: false; error: string }> {
    if (this.isSetupRequired()) {
      return { ok: false, error: 'Vui lòng hoàn tất thiết lập mật khẩu quản trị lần đầu.' };
    }

    const cleanUser = username.trim();

    if (this.envPassword.length > 0) {
      const userMatch = timingSafeStringEqual(cleanUser, this.envUsername);
      const passMatch = timingSafeStringEqual(password, this.envPassword);
      if (!userMatch || !passMatch) {
        return { ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
      }
      const token = this.createSession(this.envUsername);
      return { ok: true, token, username: this.envUsername };
    }

    const claimed = this.readClaimedCredential();
    if (!claimed) {
      return { ok: false, error: 'Tài khoản quản trị chưa được thiết lập.' };
    }

    const userMatch = timingSafeStringEqual(cleanUser, claimed.username);
    const candidateHash = await hashPasswordScrypt(password, claimed.salt);
    const passMatch = timingSafeStringEqual(candidateHash, claimed.hash);

    if (!userMatch || !passMatch) {
      return { ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
    }

    const token = this.createSession(claimed.username);
    return { ok: true, token, username: claimed.username };
  }

  /**
   * Stateless HMAC-SHA256 signed Bearer token so serverless functions on Vercel
   * verify sessions cleanly across instances without shared RAM.
   */
  private createSession(username: string): string {
    const payload = Buffer.from(
      JSON.stringify({
        u: username,
        exp: Date.now() + SESSION_TTL_MS,
        jti: crypto.randomBytes(12).toString('hex'),
      }),
      'utf8',
    ).toString('base64url');

    const sig = crypto
      .createHmac('sha256', this.getSigningKey())
      .update(payload)
      .digest('base64url');

    return `${payload}.${sig}`;
  }

  public verifyBearerHeader(authHeader: string | undefined): SessionRecord | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token || this.revokedTokens.has(token)) return null;

    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return null;

    const expectedSig = crypto
      .createHmac('sha256', this.getSigningKey())
      .update(payloadB64)
      .digest('base64url');

    if (!timingSafeStringEqual(sigB64, expectedSig)) return null;

    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        u?: unknown;
        exp?: unknown;
      };
      if (typeof parsed.u !== 'string' || typeof parsed.exp !== 'number') return null;
      if (Date.now() > parsed.exp) return null;
      return { username: parsed.u, expiresAt: parsed.exp };
    } catch {
      return null;
    }
  }

  public revokeBearerHeader(authHeader: string | undefined): void {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return;
    const token = authHeader.slice(7).trim();
    if (token) {
      this.revokedTokens.add(token);
      if (this.revokedTokens.size > 2000) {
        this.revokedTokens.clear();
      }
    }
  }
}
