import crypto from 'node:crypto';
import fs from 'node:fs';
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
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly envUsername: string;
  private readonly envPassword: string;

  constructor(
    dataDir = path.resolve(process.cwd(), 'data'),
    env: { username?: string; password?: string } = {
      username: process.env.ADMIN_USERNAME,
      password: process.env.ADMIN_PASSWORD,
    },
  ) {
    const resolvedDir = path.resolve(dataDir);
    fs.mkdirSync(resolvedDir, { recursive: true });
    this.authFilePath = path.resolve(resolvedDir, 'admin-auth.json');
    this.envUsername = (env.username || 'lekimlam').trim();
    this.envPassword = (env.password || '').trim();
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

  /**
   * Returns true if neither process.env.ADMIN_PASSWORD nor a claimed server hash exists yet.
   */
  public isSetupRequired(): boolean {
    if (this.envPassword.length > 0) return false;
    return this.readClaimedCredential() === null;
  }

  public getDefaultUsername(): string {
    const claimed = this.readClaimedCredential();
    if (this.envPassword.length > 0) return this.envUsername;
    return claimed?.username || this.envUsername;
  }

  /**
   * One-time bootstrap route that atomically hashes and stores the initial admin password.
   * Permanently locks itself once claimed or when ADMIN_PASSWORD env var is configured.
   */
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
      // Atomic exclusive create prevents race conditions on double-claim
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

    // Configured process.env password always takes precedence over claimed fallback hash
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

  private createSession(username: string): string {
    const token = crypto.randomBytes(32).toString('hex');
    this.sessions.set(token, {
      username,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });
    return token;
  }

  public verifyBearerHeader(authHeader: string | undefined): SessionRecord | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const session = this.sessions.get(token);
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(token);
      return null;
    }
    return session;
  }

  public revokeBearerHeader(authHeader: string | undefined): void {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return;
    const token = authHeader.slice(7).trim();
    if (token) {
      this.sessions.delete(token);
    }
  }
}
