import { createClient, type Client, type InStatement, type Row } from '@libsql/client';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type UserRole = 'admin' | 'user';
export type UserStatus = 'active' | 'suspended' | 'banned';
export type UserPermission = 'games' | 'apps' | 'ai' | 'unblocker' | 'custom_links';

export const ALL_PERMISSIONS: readonly UserPermission[] = [
  'games',
  'apps',
  'ai',
  'unblocker',
  'custom_links',
];

export const DEFAULT_USER_PERMISSIONS: UserPermission[] = [
  'games',
  'apps',
  'ai',
  'unblocker',
  'custom_links',
];

// Strictly only these two accounts can EVER hold administrator privileges.
export const ADMIN_USERNAMES = new Set<string>(['sairenqat377', 'mohamadqatlish']);

export interface PublicUser {
  id: string;
  username: string;
  role: UserRole;
  status: UserStatus;
  permissions: UserPermission[];
  lastRoute: string | null;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

interface DbUserRow {
  id: string;
  username: string;
  username_lower: string;
  password_hash: string;
  role: string;
  status: string;
  permissions: string;
  last_route?: string | null;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
}

const USER_SELECT_COLS =
  'id, username, username_lower, password_hash, role, status, permissions, last_route, created_at, updated_at, last_login_at';

interface DbConfigInfo {
  url: string;
  authToken?: string;
  dbFilePath?: string;
  isPersistentRemote: boolean;
  isCustomPersistentPath: boolean;
}

function resolveDbConfig(): DbConfigInfo {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoAuthToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (tursoUrl) {
    return {
      url: tursoUrl,
      ...(tursoAuthToken ? { authToken: tursoAuthToken } : {}),
      isPersistentRemote: true,
      isCustomPersistentPath: true,
    };
  }

  const explicitFile = process.env.NOVENTRA_DB_PATH?.trim();
  let dbPath: string;
  let isCustomPersistentPath = false;

  if (explicitFile) {
    dbPath = path.resolve(explicitFile);
    isCustomPersistentPath = true;
  } else {
    const envDataDir = process.env.NOVENTRA_DATA_DIR?.trim() || process.env.DATA_DIR?.trim();
    if (envDataDir) {
      dbPath = path.join(path.resolve(envDataDir), 'noventra-auth.db');
      isCustomPersistentPath = true;
    } else {
      const baseTmp = process.env.VERCEL === '1' ? '/tmp' : process.cwd();
      dbPath = path.join(path.resolve(baseTmp, 'data'), 'noventra-auth.db');
    }
  }

  return {
    url: `file:${dbPath}`,
    dbFilePath: dbPath,
    isPersistentRemote: false,
    isCustomPersistentPath,
  };
}

let dbClient: Client | null = null;
let warnedEphemeral = false;

function getDbClient(): Client {
  if (!dbClient) {
    const cfg = resolveDbConfig();
    if (
      !warnedEphemeral &&
      (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') &&
      !cfg.isCustomPersistentPath
    ) {
      warnedEphemeral = true;
      console.warn(
        '[Noventra] Warning: Neither TURSO_DATABASE_URL nor NOVENTRA_DATA_DIR is set. Using ephemeral local SQLite storage; configure Turso (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN) or a persistent volume so user accounts survive restarts.'
      );
    }
    if (cfg.dbFilePath) {
      fs.mkdirSync(path.dirname(cfg.dbFilePath), { recursive: true });
    }
    dbClient = createClient({
      url: cfg.url,
      ...(cfg.authToken ? { authToken: cfg.authToken } : {}),
    });
  }
  return dbClient;
}

const client = {
  execute: (stmt: InStatement) => getDbClient().execute(stmt),
  close: () => {
    if (dbClient) {
      dbClient.close();
      dbClient = null;
    }
  },
};

let initPromise: Promise<void> | null = null;

async function initializeDatabase(): Promise<void> {
  const cfg = resolveDbConfig();
  if (!cfg.isPersistentRemote) {
    await client.execute('PRAGMA journal_mode = WAL;');
    await client.execute('PRAGMA synchronous = NORMAL;');
    await client.execute('PRAGMA busy_timeout = 5000;');
  }
  await client.execute('PRAGMA foreign_keys = ON;');

  await client.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      username_lower TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned')),
      permissions TEXT NOT NULL DEFAULT '["games","apps","ai","unblocker","custom_links"]',
      last_route TEXT DEFAULT 'noventra://newtab',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  await client.execute('CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);');
  await client.execute('CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);');

  try {
    await client.execute(`ALTER TABLE users ADD COLUMN last_route TEXT DEFAULT 'noventra://newtab';`);
  } catch {
    // Column already exists
  }

  await syncEnvConfiguredAdminsInternal();
}

export function ensureDbReady(): Promise<void> {
  if (!initPromise) {
    initPromise = initializeDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export function getDbPersistenceInfo(): { mode: 'turso' | 'local-persistent' | 'local-ephemeral' } {
  const cfg = resolveDbConfig();
  if (cfg.isPersistentRemote) return { mode: 'turso' };
  if (cfg.isCustomPersistentPath) return { mode: 'local-persistent' };
  return { mode: 'local-ephemeral' };
}

export async function closeAuthDb(): Promise<void> {
  if (!dbClient) return;
  try {
    if (!resolveDbConfig().isPersistentRemote) {
      await client.execute('PRAGMA wal_checkpoint(TRUNCATE);');
    }
  } catch {
    // Ignore checkpoint errors during shutdown
  }
  try {
    client.close();
  } catch {
    // Ignore close errors
  }
  initPromise = null;
}

function rowToDbUser(row: Row): DbUserRow {
  return {
    id: String(row.id),
    username: String(row.username),
    username_lower: String(row.username_lower),
    password_hash: String(row.password_hash),
    role: String(row.role),
    status: String(row.status),
    permissions: String(row.permissions),
    last_route: row.last_route == null ? null : String(row.last_route),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    last_login_at: row.last_login_at == null ? null : String(row.last_login_at),
  };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const actualBuf = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
}

const DUMMY_PASSWORD_HASH = hashPassword('noventra-dummy-timing-guard-placeholder');

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function isAdminUsername(username: string): boolean {
  return ADMIN_USERNAMES.has(username.trim().toLowerCase());
}

export function resolveEffectiveRole(usernameLower: string): UserRole {
  return ADMIN_USERNAMES.has(usernameLower) ? 'admin' : 'user';
}

function getEnvAdminPassword(usernameLower: string): string | null {
  if (usernameLower === 'sairenqat377') {
    const val = process.env.ADMIN_SAIRENQAT377_PASSWORD?.trim();
    return val ? val : null;
  }
  if (usernameLower === 'mohamadqatlish') {
    const val = process.env.ADMIN_MOHAMADQATLISH_PASSWORD?.trim();
    return val ? val : null;
  }
  return null;
}

function parsePermissions(raw: string, role: UserRole): UserPermission[] {
  if (role === 'admin') {
    return [...ALL_PERMISSIONS];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_USER_PERMISSIONS];
    const allowed = new Set<UserPermission>(ALL_PERMISSIONS);
    const cleaned = parsed.filter(
      (item): item is UserPermission => typeof item === 'string' && allowed.has(item as UserPermission)
    );
    return Array.from(new Set(cleaned));
  } catch {
    return [...DEFAULT_USER_PERMISSIONS];
  }
}

export function sanitizePermissionsInput(input: unknown): UserPermission[] | null {
  if (!Array.isArray(input)) return null;
  const allowed = new Set<UserPermission>(ALL_PERMISSIONS);
  const result: UserPermission[] = [];
  for (const entry of input) {
    if (typeof entry !== 'string' || !allowed.has(entry as UserPermission)) {
      return null;
    }
    if (!result.includes(entry as UserPermission)) {
      result.push(entry as UserPermission);
    }
  }
  return result;
}

function sanitizeRouteForRole(rawRoute: unknown, role: UserRole): string {
  if (typeof rawRoute !== 'string') return 'noventra://newtab';
  const trimmed = rawRoute.trim();
  if (!trimmed.startsWith('noventra://') || trimmed.length > 1024) {
    return 'noventra://newtab';
  }
  if (trimmed === 'noventra://admin' && role !== 'admin') {
    return 'noventra://newtab';
  }
  return trimmed;
}

function toPublicUser(row: DbUserRow): PublicUser {
  const effectiveRole = resolveEffectiveRole(row.username_lower);
  const status: UserStatus =
    effectiveRole === 'admin'
      ? 'active'
      : row.status === 'suspended' || row.status === 'banned'
        ? row.status
        : 'active';

  return {
    id: row.id,
    username: row.username,
    role: effectiveRole,
    status,
    permissions: parsePermissions(row.permissions, effectiveRole),
    lastRoute: sanitizeRouteForRole(row.last_route, effectiveRole),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

export function validateUsername(raw: unknown): { ok: true; username: string; lower: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Username is required.' };
  }
  const username = raw.trim();
  if (username.length < 3 || username.length > 32) {
    return { ok: false, error: 'Username must be between 3 and 32 characters.' };
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    return {
      ok: false,
      error: 'Username can only contain letters, numbers, periods, underscores, and hyphens.',
    };
  }
  return { ok: true, username, lower: username.toLowerCase() };
}

export function validatePassword(raw: unknown): { ok: true; password: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Password is required.' };
  }
  if (raw.length < 8 || raw.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }
  return { ok: true, password: raw };
}

async function syncEnvConfiguredAdminsInternal(): Promise<void> {
  const now = new Date().toISOString();
  for (const adminName of ADMIN_USERNAMES) {
    const envPwd = getEnvAdminPassword(adminName);
    if (!envPwd) continue;

    const res = await client.execute({
      sql: 'SELECT id FROM users WHERE username_lower = ?',
      args: [adminName],
    });
    const existingId = res.rows[0]?.id ? String(res.rows[0].id) : null;

    if (!existingId) {
      await client.execute({
        sql: `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at)
              VALUES (?, ?, ?, ?, 'admin', 'active', ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          adminName,
          adminName,
          hashPassword(envPwd),
          JSON.stringify(ALL_PERMISSIONS),
          now,
          now,
        ],
      });
    } else {
      await client.execute({
        sql: `UPDATE users
              SET role = 'admin', status = 'active', permissions = ?, password_hash = ?, updated_at = ?
              WHERE id = ?`,
        args: [JSON.stringify(ALL_PERMISSIONS), hashPassword(envPwd), now, existingId],
      });
    }
  }
}

export async function syncEnvConfiguredAdmins(): Promise<void> {
  await ensureDbReady();
  await syncEnvConfiguredAdminsInternal();
}

export async function getUnclaimedAdminUsernames(): Promise<string[]> {
  await ensureDbReady();
  const unclaimed: string[] = [];
  for (const adminName of ADMIN_USERNAMES) {
    if (getEnvAdminPassword(adminName)) continue;
    const res = await client.execute({
      sql: 'SELECT id FROM users WHERE username_lower = ?',
      args: [adminName],
    });
    if (res.rows.length === 0) unclaimed.push(adminName);
  }
  return unclaimed;
}

export async function cleanupExpiredSessions(): Promise<void> {
  await ensureDbReady();
  await client.execute({
    sql: 'DELETE FROM sessions WHERE expires_at <= ?',
    args: [Date.now()],
  });
}

export async function createSession(
  userId: string,
  rememberMe: boolean
): Promise<{ token: string; expiresAt: number }> {
  await ensureDbReady();
  await cleanupExpiredSessions();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  const expiresAt = Date.now() + ttlMs;
  const now = new Date().toISOString();

  await client.execute({
    sql: `INSERT INTO sessions (id, token_hash, user_id, remember_me, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [crypto.randomUUID(), tokenHash, userId, rememberMe ? 1 : 0, expiresAt, now],
  });

  return { token, expiresAt };
}

export async function revokeSessionByToken(rawToken: string): Promise<void> {
  await ensureDbReady();
  const tokenHash = hashSessionToken(rawToken);
  await client.execute({
    sql: 'DELETE FROM sessions WHERE token_hash = ?',
    args: [tokenHash],
  });
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await ensureDbReady();
  await client.execute({
    sql: 'DELETE FROM sessions WHERE user_id = ?',
    args: [userId],
  });
}

export async function getUserBySessionToken(
  rawToken: string
): Promise<{ user: PublicUser; statusError?: string } | null> {
  if (!rawToken || typeof rawToken !== 'string') return null;
  await ensureDbReady();
  const tokenHash = hashSessionToken(rawToken);
  const nowMs = Date.now();

  const res = await client.execute({
    sql: `SELECT u.id, u.username, u.username_lower, u.password_hash, u.role, u.status, u.permissions, u.last_route, u.created_at, u.updated_at, u.last_login_at,
                 s.id AS session_id, s.expires_at AS session_expires_at
          FROM sessions s
          JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ?`,
    args: [tokenHash],
  });

  const rawRow = res.rows[0];
  if (!rawRow) return null;

  const sessionId = String(rawRow.session_id);
  const sessionExpiresAt = Number(rawRow.session_expires_at);
  const row = rowToDbUser(rawRow);

  if (sessionExpiresAt <= nowMs) {
    await client.execute({
      sql: 'DELETE FROM sessions WHERE id = ?',
      args: [sessionId],
    });
    return null;
  }

  const effectiveRole = resolveEffectiveRole(row.username_lower);
  if (effectiveRole !== 'admin' && row.status !== 'active') {
    await client.execute({
      sql: 'DELETE FROM sessions WHERE user_id = ?',
      args: [row.id],
    });
    return {
      user: toPublicUser(row),
      statusError:
        row.status === 'banned'
          ? 'This account has been banned.'
          : 'This account has been suspended.',
    };
  }

  return { user: toPublicUser(row) };
}

export async function registerRegularUser(
  usernameRaw: unknown,
  passwordRaw: unknown
): Promise<{ ok: true; user: PublicUser } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const uCheck = validateUsername(usernameRaw);
  if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };

  const pCheck = validatePassword(passwordRaw);
  if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

  if (ADMIN_USERNAMES.has(uCheck.lower)) {
    const existingAdmin = await client.execute({
      sql: 'SELECT id FROM users WHERE username_lower = ?',
      args: [uCheck.lower],
    });
    if (existingAdmin.rows.length > 0 || getEnvAdminPassword(uCheck.lower)) {
      return { ok: false, status: 409, error: 'That username is already taken.' };
    }
    return {
      ok: false,
      status: 403,
      error: 'Administrator accounts must be initialized via the Admin Setup tab.',
    };
  }

  const existing = await client.execute({
    sql: 'SELECT id FROM users WHERE username_lower = ?',
    args: [uCheck.lower],
  });
  if (existing.rows.length > 0) {
    return { ok: false, status: 409, error: 'That username is already taken.' };
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const passwordHash = hashPassword(pCheck.password);

  try {
    await client.execute({
      sql: `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at, last_login_at)
            VALUES (?, ?, ?, ?, 'user', 'active', ?, ?, ?, ?)`,
      args: [
        id,
        uCheck.username,
        uCheck.lower,
        passwordHash,
        JSON.stringify(DEFAULT_USER_PERMISSIONS),
        now,
        now,
        now,
      ],
    });
  } catch {
    return { ok: false, status: 409, error: 'That username is already taken.' };
  }

  const created = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [id],
  });

  return { ok: true, user: toPublicUser(rowToDbUser(created.rows[0])) };
}

export async function claimAdminAccount(
  usernameRaw: unknown,
  passwordRaw: unknown
): Promise<{ ok: true; user: PublicUser } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const uCheck = validateUsername(usernameRaw);
  if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };

  if (!ADMIN_USERNAMES.has(uCheck.lower)) {
    return {
      ok: false,
      status: 403,
      error: 'Only designated administrator usernames can be claimed here.',
    };
  }

  if (getEnvAdminPassword(uCheck.lower)) {
    return {
      ok: false,
      status: 409,
      error: 'This administrator account is already configured via environment secrets.',
    };
  }

  const pCheck = validatePassword(passwordRaw);
  if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

  const existing = await client.execute({
    sql: 'SELECT id FROM users WHERE username_lower = ?',
    args: [uCheck.lower],
  });
  if (existing.rows.length > 0) {
    return {
      ok: false,
      status: 409,
      error: 'This administrator account has already been claimed. Please sign in.',
    };
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const passwordHash = hashPassword(pCheck.password);

  try {
    await client.execute({
      sql: `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at, last_login_at)
            VALUES (?, ?, ?, ?, 'admin', 'active', ?, ?, ?, ?)`,
      args: [
        id,
        uCheck.lower,
        uCheck.lower,
        passwordHash,
        JSON.stringify(ALL_PERMISSIONS),
        now,
        now,
        now,
      ],
    });
  } catch {
    return {
      ok: false,
      status: 409,
      error: 'This administrator account has already been claimed. Please sign in.',
    };
  }

  const created = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [id],
  });

  return { ok: true, user: toPublicUser(rowToDbUser(created.rows[0])) };
}

export async function authenticateUser(
  usernameRaw: unknown,
  passwordRaw: unknown
): Promise<{ ok: true; user: PublicUser } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const uCheck = validateUsername(usernameRaw);
  if (!uCheck.ok || typeof passwordRaw !== 'string' || !passwordRaw) {
    verifyPassword('invalid-check', DUMMY_PASSWORD_HASH);
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }

  const res = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE username_lower = ?`,
    args: [uCheck.lower],
  });
  const row = res.rows[0] ? rowToDbUser(res.rows[0]) : undefined;

  const envAdminPwd = getEnvAdminPassword(uCheck.lower);
  if (envAdminPwd && ADMIN_USERNAMES.has(uCheck.lower)) {
    const expectedBuf = Buffer.from(envAdminPwd, 'utf8');
    const actualBuf = Buffer.from(passwordRaw, 'utf8');
    const matches =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    if (!matches) {
      return { ok: false, status: 401, error: 'Invalid username or password.' };
    }
    await syncEnvConfiguredAdminsInternal();
    const syncedRes = await client.execute({
      sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE username_lower = ?`,
      args: [uCheck.lower],
    });
    const synced = rowToDbUser(syncedRes.rows[0]);
    const now = new Date().toISOString();
    await client.execute({
      sql: 'UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?',
      args: [now, now, synced.id],
    });
    synced.last_login_at = now;
    return { ok: true, user: toPublicUser(synced) };
  }

  if (!row) {
    verifyPassword(passwordRaw, DUMMY_PASSWORD_HASH);
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }

  const valid = verifyPassword(passwordRaw, row.password_hash);
  if (!valid) {
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }

  const effectiveRole = resolveEffectiveRole(row.username_lower);
  if (effectiveRole !== 'admin') {
    if (row.status === 'suspended') {
      return {
        ok: false,
        status: 403,
        error: 'This account is suspended. Contact an administrator.',
      };
    }
    if (row.status === 'banned') {
      return { ok: false, status: 403, error: 'This account has been banned.' };
    }
  }

  const now = new Date().toISOString();
  await client.execute({
    sql: 'UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?',
    args: [now, now, row.id],
  });
  row.last_login_at = now;

  return { ok: true, user: toPublicUser(row) };
}

export async function changeOwnPassword(
  userId: string,
  usernameLower: string,
  currentPasswordRaw: unknown,
  newPasswordRaw: unknown
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  if (getEnvAdminPassword(usernameLower)) {
    return {
      ok: false,
      status: 400,
      error: 'This administrator password is managed via environment secrets.',
    };
  }

  if (typeof currentPasswordRaw !== 'string' || !currentPasswordRaw) {
    return { ok: false, status: 400, error: 'Current password is required.' };
  }

  const newCheck = validatePassword(newPasswordRaw);
  if (!newCheck.ok) {
    return { ok: false, status: 400, error: newCheck.error };
  }

  const res = await client.execute({
    sql: 'SELECT id, password_hash FROM users WHERE id = ?',
    args: [userId],
  });
  const row = res.rows[0];

  if (!row) {
    return { ok: false, status: 404, error: 'Account not found.' };
  }

  if (!verifyPassword(currentPasswordRaw, String(row.password_hash))) {
    return { ok: false, status: 401, error: 'Current password is incorrect.' };
  }

  const now = new Date().toISOString();
  await client.execute({
    sql: 'UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?',
    args: [hashPassword(newCheck.password), now, userId],
  });

  return { ok: true };
}

function escapeSqlLike(input: string): string {
  return input.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function listAllUsersForAdmin(
  searchQuery = '',
  statusFilter: 'all' | UserStatus = 'all'
): Promise<{
  users: PublicUser[];
  summary: {
    total: number;
    active: number;
    suspended: number;
    banned: number;
    admins: number;
  };
}> {
  await ensureDbReady();
  const allRes = await client.execute(
    `SELECT ${USER_SELECT_COLS} FROM users ORDER BY created_at DESC`
  );
  const allRows = allRes.rows.map(rowToDbUser);

  const summary = {
    total: allRows.length,
    active: 0,
    suspended: 0,
    banned: 0,
    admins: 0,
  };

  for (const r of allRows) {
    const pub = toPublicUser(r);
    if (pub.role === 'admin') summary.admins++;
    if (pub.status === 'active') summary.active++;
    else if (pub.status === 'suspended') summary.suspended++;
    else if (pub.status === 'banned') summary.banned++;
  }

  const trimmed = searchQuery.trim().toLowerCase();
  let rows: DbUserRow[];
  if (trimmed) {
    const pattern = `%${escapeSqlLike(trimmed)}%`;
    const filteredRes = await client.execute({
      sql: `SELECT ${USER_SELECT_COLS}
            FROM users
            WHERE username_lower LIKE ? ESCAPE '\\'
            ORDER BY created_at DESC`,
      args: [pattern],
    });
    rows = filteredRes.rows.map(rowToDbUser);
  } else {
    rows = allRows;
  }

  const users = rows
    .map(toPublicUser)
    .filter((u) => (statusFilter === 'all' ? true : u.status === statusFilter));

  return { users, summary };
}

export async function adminUpdateUserStatus(
  targetUserId: string,
  nextStatus: UserStatus
): Promise<{ ok: true; user: PublicUser } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const res = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });
  const row = res.rows[0] ? rowToDbUser(res.rows[0]) : undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  if (ADMIN_USERNAMES.has(row.username_lower)) {
    return { ok: false, status: 403, error: 'Administrator accounts cannot be suspended or banned.' };
  }

  const now = new Date().toISOString();
  await client.execute({
    sql: 'UPDATE users SET status = ?, updated_at = ? WHERE id = ?',
    args: [nextStatus, now, targetUserId],
  });

  if (nextStatus !== 'active') {
    await revokeUserSessions(targetUserId);
  }

  const updatedRes = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });

  return { ok: true, user: toPublicUser(rowToDbUser(updatedRes.rows[0])) };
}

export async function adminUpdateUserPermissions(
  targetUserId: string,
  permissionsInput: unknown
): Promise<{ ok: true; user: PublicUser } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const cleaned = sanitizePermissionsInput(permissionsInput);
  if (!cleaned) {
    return { ok: false, status: 400, error: 'Invalid permissions list.' };
  }

  const res = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });
  const row = res.rows[0] ? rowToDbUser(res.rows[0]) : undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  if (ADMIN_USERNAMES.has(row.username_lower)) {
    return {
      ok: false,
      status: 403,
      error: 'Administrator accounts always retain full permissions.',
    };
  }

  const now = new Date().toISOString();
  await client.execute({
    sql: 'UPDATE users SET permissions = ?, updated_at = ? WHERE id = ?',
    args: [JSON.stringify(cleaned), now, targetUserId],
  });

  const updatedRes = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });

  return { ok: true, user: toPublicUser(rowToDbUser(updatedRes.rows[0])) };
}

export async function adminResetUserPassword(
  targetUserId: string,
  newPasswordRaw: unknown
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const pCheck = validatePassword(newPasswordRaw);
  if (!pCheck.ok) {
    return { ok: false, status: 400, error: pCheck.error };
  }

  const res = await client.execute({
    sql: 'SELECT id, username_lower FROM users WHERE id = ?',
    args: [targetUserId],
  });
  const row = res.rows[0];

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  if (ADMIN_USERNAMES.has(String(row.username_lower))) {
    return {
      ok: false,
      status: 403,
      error: 'Administrators must change their own password via Account Settings or Secrets.',
    };
  }

  const now = new Date().toISOString();
  await client.execute({
    sql: 'UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?',
    args: [hashPassword(pCheck.password), now, targetUserId],
  });
  await revokeUserSessions(targetUserId);

  return { ok: true };
}

export async function adminDeleteUser(
  targetUserId: string,
  actingAdminId: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  if (targetUserId === actingAdminId) {
    return { ok: false, status: 403, error: 'You cannot delete your own account.' };
  }

  const res = await client.execute({
    sql: 'SELECT id, username_lower FROM users WHERE id = ?',
    args: [targetUserId],
  });
  const row = res.rows[0];

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  if (ADMIN_USERNAMES.has(String(row.username_lower))) {
    return { ok: false, status: 403, error: 'Administrator accounts cannot be deleted.' };
  }

  await revokeUserSessions(targetUserId);
  await client.execute({
    sql: 'DELETE FROM users WHERE id = ?',
    args: [targetUserId],
  });
  return { ok: true };
}

export async function updateUserLastRoute(
  userId: string,
  role: UserRole,
  rawRoute: unknown
): Promise<string> {
  await ensureDbReady();
  const safeRoute = sanitizeRouteForRole(rawRoute, role);
  await client.execute({
    sql: 'UPDATE users SET last_route = ? WHERE id = ?',
    args: [safeRoute, userId],
  });
  return safeRoute;
}

export interface SavedProfileSummary {
  username: string;
  role: UserRole;
  status: UserStatus;
}

export async function resolveSavedProfiles(usernamesInput: unknown): Promise<SavedProfileSummary[]> {
  if (!Array.isArray(usernamesInput)) return [];
  await ensureDbReady();
  const seen = new Set<string>();
  const results: SavedProfileSummary[] = [];

  for (const raw of usernamesInput.slice(0, 12)) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (!lower || seen.has(lower)) continue;
    seen.add(lower);

    const res = await client.execute({
      sql: 'SELECT username, username_lower, status FROM users WHERE username_lower = ?',
      args: [lower],
    });
    const row = res.rows[0];

    if (!row) continue;
    const role = resolveEffectiveRole(String(row.username_lower));
    const rawStatus = String(row.status);
    const status: UserStatus =
      role === 'admin'
        ? 'active'
        : rawStatus === 'suspended' || rawStatus === 'banned'
          ? rawStatus
          : 'active';

    results.push({
      username: String(row.username),
      role,
      status,
    });
  }

  return results;
}
