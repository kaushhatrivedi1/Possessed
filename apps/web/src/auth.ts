/**
 * Minimal, self-contained accounts for Possessed: username + password (scrypt-hashed,
 * never stored in plaintext), server-side sessions, and run ownership. SQLite via
 * node:sqlite (built into Node 22.13+). A demo auth store — no email verification or
 * password reset — but passwords are hashed and sessions are opaque random tokens.
 */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createRequire } from 'node:module';
import type { DatabaseSync as Db } from 'node:sqlite';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

export interface User {
  id: string;
  username: string;
}

export class AuthStore {
  private db: Db;

  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, created_at TEXT NOT NULL)`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL)`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS run_owners (run_id TEXT PRIMARY KEY, user_id TEXT NOT NULL)`);
  }

  /** Create an account and open a session. Throws a user-facing message on bad input. */
  signup(username: string, password: string): { token: string; user: User } {
    const u = (username ?? '').trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(u)) throw new Error('Username must be 3–32 characters: letters, numbers, . _ or -');
    if ((password ?? '').length < 6) throw new Error('Password must be at least 6 characters');
    if (this.db.prepare('SELECT 1 FROM users WHERE username = ?').get(u)) throw new Error('That username is taken');
    const id = randomBytes(12).toString('hex');
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    this.db.prepare('INSERT INTO users (id, username, salt, hash, created_at) VALUES (?, ?, ?, ?, ?)').run(id, u, salt, hash, new Date().toISOString());
    return { token: this.startSession(id), user: { id, username: u } };
  }

  /** Verify a username/password and open a session. */
  login(username: string, password: string): { token: string; user: User } {
    const u = (username ?? '').trim().toLowerCase();
    const row = this.db.prepare('SELECT id, salt, hash FROM users WHERE username = ?').get(u) as
      | { id: string; salt: string; hash: string }
      | undefined;
    if (!row) throw new Error('No account with that username');
    const attempt = scryptSync(password ?? '', row.salt, 64);
    const stored = Buffer.from(row.hash, 'hex');
    if (attempt.length !== stored.length || !timingSafeEqual(attempt, stored)) throw new Error('Wrong password');
    return { token: this.startSession(row.id), user: { id: row.id, username: u } };
  }

  private startSession(userId: string): string {
    const token = randomBytes(24).toString('hex');
    this.db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, new Date().toISOString());
    return token;
  }

  logout(token?: string): void {
    if (token) this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }

  /** The user for a session token, or null. */
  user(token?: string): User | null {
    if (!token) return null;
    const row = this.db
      .prepare('SELECT u.id AS id, u.username AS username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?')
      .get(token) as { id: string; username: string } | undefined;
    return row ? { id: row.id, username: row.username } : null;
  }

  setRunOwner(runId: string, userId: string): void {
    this.db.prepare('INSERT OR IGNORE INTO run_owners (run_id, user_id) VALUES (?, ?)').run(runId, userId);
  }

  /** Map of run_id -> owner username, for annotating the run list. */
  owners(): Map<string, string> {
    const rows = this.db
      .prepare('SELECT r.run_id AS run_id, u.username AS username FROM run_owners r JOIN users u ON u.id = r.user_id')
      .all() as { run_id: string; username: string }[];
    return new Map(rows.map((r) => [r.run_id, r.username]));
  }
}

/** Read one cookie value from a request header, without a cookie-parser dependency. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}
