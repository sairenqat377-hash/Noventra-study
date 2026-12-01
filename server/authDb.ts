import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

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

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'noventra-auth.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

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

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    remember_me INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
`);

// Safe non-destructive migration for existing databases
try {
  db.exec(`ALTER TABLE users ADD COLUMN last_route TEXT DEFAULT 'noventra://newtab';`);
} catch {
  // Column already exists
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

// Keep env-configured administrator accounts synchronized on server startup
export function syncEnvConfiguredAdmins(): void {
  const now = new Date().toISOString();
  for (const adminName of ADMIN_USERNAMES) {
    const envPwd = getEnvAdminPassword(adminName);
    if (!envPwd) continue;

    const existing = db
      .prepare('SELECT id, password_hash FROM users WHERE username_lower = ?')
      .get(adminName) as { id: string; password_hash: string } | undefined;

    if (!existing) {
      db.prepare(
        `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'admin', 'active', ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        adminName,
        adminName,
        hashPassword(envPwd),
        JSON.stringify(ALL_PERMISSIONS),
        now,
        now
      );
    } else {
      db.prepare(
        `UPDATE users
         SET role = 'admin', status = 'active', permissions = ?, password_hash = ?, updated_at = ?
         WHERE id = ?`
      ).run(JSON.stringify(ALL_PERMISSIONS), hashPassword(envPwd), now, existing.id);
    }
  }
}

syncEnvConfiguredAdmins();

export function getUnclaimedAdminUsernames(): string[] {
  const unclaimed: string[] = [];
  for (const adminName of ADMIN_USERNAMES) {
    if (getEnvAdminPassword(adminName)) continue;
    const row = db
      .prepare('SELECT id FROM users WHERE username_lower = ?')
      .get(adminName) as { id: string } | undefined;
    if (!row) unclaimed.push(adminName);
  }
  return unclaimed;
}

export function cleanupExpiredSessions(): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
}

export function createSession(
  userId: string,
  rememberMe: boolean
): { token: string; expiresAt: number } {
  cleanupExpiredSessions();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  const expiresAt = Date.now() + ttlMs;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO sessions (id, token_hash, user_id, remember_me, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), tokenHash, userId, rememberMe ? 1 : 0, expiresAt, now);

  return { token, expiresAt };
}

export function revokeSessionByToken(rawToken: string): void {
  const tokenHash = hashSessionToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function revokeUserSessions(userId: string): void {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function getUserBySessionToken(
  rawToken: string
): { user: PublicUser; statusError?: string } | null {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashSessionToken(rawToken);
  const nowMs = Date.now();

  const row = db
    .prepare(
      `SELECT u.id, u.username, u.username_lower, u.password_hash, u.role, u.status, u.permissions, u.last_route, u.created_at, u.updated_at, u.last_login_at,
              s.id AS session_id, s.expires_at AS session_expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as (DbUserRow & { session_id: string; session_expires_at: number }) | undefined;

  if (!row) return null;

  if (row.session_expires_at <= nowMs) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    return null;
  }

  const effectiveRole = resolveEffectiveRole(row.username_lower);
  if (effectiveRole !== 'admin' && row.status !== 'active') {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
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

export function registerRegularUser(
  usernameRaw: unknown,
  passwordRaw: unknown
): { ok: true; user: PublicUser } | { ok: false; status: number; error: string } {
  const uCheck = validateUsername(usernameRaw);
  if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };

  const pCheck = validatePassword(passwordRaw);
  if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

  if (ADMIN_USERNAMES.has(uCheck.lower)) {
    const existingAdmin = db
      .prepare('SELECT id FROM users WHERE username_lower = ?')
      .get(uCheck.lower) as { id: string } | undefined;
    if (existingAdmin || getEnvAdminPassword(uCheck.lower)) {
      return { ok: false, status: 409, error: 'That username is already taken.' };
    }
    return {
      ok: false,
      status: 403,
      error: 'Administrator accounts must be initialized via the Admin Setup tab.',
    };
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE username_lower = ?')
    .get(uCheck.lower) as { id: string } | undefined;
  if (existing) {
    return { ok: false, status: 409, error: 'That username is already taken.' };
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const passwordHash = hashPassword(pCheck.password);

  try {
    db.prepare(
      `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at, last_login_at)
       VALUES (?, ?, ?, ?, 'user', 'active', ?, ?, ?, ?)`
    ).run(
      id,
      uCheck.username,
      uCheck.lower,
      passwordHash,
      JSON.stringify(DEFAULT_USER_PERMISSIONS),
      now,
      now,
      now
    );
  } catch {
    return { ok: false, status: 409, error: 'That username is already taken.' };
  }

  const created = db
    .prepare(
      `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`
    )
    .get(id) as unknown as DbUserRow;

  return { ok: true, user: toPublicUser(created) };
}

export function claimAdminAccount(
  usernameRaw: unknown,
  passwordRaw: unknown
): { ok: true; user: PublicUser } | { ok: false; status: number; error: string } {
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

  const existing = db
    .prepare('SELECT id FROM users WHERE username_lower = ?')
    .get(uCheck.lower) as { id: string } | undefined;
  if (existing) {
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
    db.prepare(
      `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at, last_login_at)
       VALUES (?, ?, ?, ?, 'admin', 'active', ?, ?, ?, ?)`
    ).run(
      id,
      uCheck.lower,
      uCheck.lower,
      passwordHash,
      JSON.stringify(ALL_PERMISSIONS),
      now,
      now,
      now
    );
  } catch {
    return {
      ok: false,
      status: 409,
      error: 'This administrator account has already been claimed. Please sign in.',
    };
  }

  const created = db
    .prepare(
      `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`
    )
    .get(id) as unknown as DbUserRow;

  return { ok: true, user: toPublicUser(created) };
}

export function authenticateUser(
  usernameRaw: unknown,
  passwordRaw: unknown
): { ok: true; user: PublicUser } | { ok: false; status: number; error: string } {
  const uCheck = validateUsername(usernameRaw);
  if (!uCheck.ok || typeof passwordRaw !== 'string' || !passwordRaw) {
    verifyPassword('invalid-check', DUMMY_PASSWORD_HASH);
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }

  const row = db
    .prepare(
      `SELECT ${USER_SELECT_COLS} FROM users WHERE username_lower = ?`
    )
    .get(uCheck.lower) as DbUserRow | undefined;

  const envAdminPwd = getEnvAdminPassword(uCheck.lower);
  if (envAdminPwd && ADMIN_USERNAMES.has(uCheck.lower)) {
    const expectedBuf = Buffer.from(envAdminPwd, 'utf8');
    const actualBuf = Buffer.from(passwordRaw, 'utf8');
    const matches =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    if (!matches) {
      return { ok: false, status: 401, error: 'Invalid username or password.' };
    }
    syncEnvConfiguredAdmins();
    const synced = db
      .prepare(
        `SELECT ${USER_SELECT_COLS} FROM users WHERE username_lower = ?`
      )
      .get(uCheck.lower) as unknown as DbUserRow;
    const now = new Date().toISOString();
    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(
      now,
      now,
      synced.id
    );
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
  db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(
    now,
    now,
    row.id
  );
  row.last_login_at = now;

  return { ok: true, user: toPublicUser(row) };
}

export function changeOwnPassword(
  userId: string,
  usernameLower: string,
  currentPasswordRaw: unknown,
  newPasswordRaw: unknown
): { ok: true } | { ok: false; status: number; error: string } {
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

  const row = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(userId) as { id: string; password_hash: string } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'Account not found.' };
  }

  if (!verifyPassword(currentPasswordRaw, row.password_hash)) {
    return { ok: false, status: 401, error: 'Current password is incorrect.' };
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(newCheck.password),
    now,
    userId
  );

  return { ok: true };
}

function escapeSqlLike(input: string): string {
  return input.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export function listAllUsersForAdmin(
  searchQuery = '',
  statusFilter: 'all' | UserStatus = 'all'
): {
  users: PublicUser[];
  summary: {
    total: number;
    active: number;
    suspended: number;
    banned: number;
    admins: number;
  };
} {
  const allRows = db
    .prepare(
      `SELECT ${USER_SELECT_COLS} FROM users ORDER BY created_at DESC`
    )
    .all() as unknown as DbUserRow[];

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
    rows = db
      .prepare(
        `SELECT id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at, last_login_at
         FROM users
         WHERE username_lower LIKE ? ESCAPE '\\'
         ORDER BY created_at DESC`
      )
      .all(pattern) as unknown as DbUserRow[];
  } else {
    rows = allRows;
  }

  const users = rows
    .map(toPublicUser)
    .filter((u) => (statusFilter === 'all' ? true : u.status === statusFilter));

  return { users, summary };
}

export function adminUpdateUserStatus(
  targetUserId: string,
  nextStatus: UserStatus
): { ok: true; user: PublicUser } | { ok: false; status: number; error: string } {
  const row = db
    .prepare(
      `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`
    )
    .get(targetUserId) as DbUserRow | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  if (ADMIN_USERNAMES.has(row.username_lower)) {
    return { ok: false, status: 403, error: 'Administrator accounts cannot be suspended or banned.' };
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').run(
    nextStatus,
    now,
    targetUserId
  );

  if (nextStatus !== 'active') {
    revokeUserSessions(targetUserId);
  }

  const updated = db
    .prepare(
      `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`
    )
    .get(targetUserId) as unknown as DbUserRow;

  return { ok: true, user: toPublicUser(updated) };
}

export function adminUpdateUserPermissions(
  targetUserId: string,
  permissionsInput: unknown
): { ok: true; user: PublicUser } | { ok: false; status: number; error: string } {
  const cleaned = sanitizePermissionsInput(permissionsInput);
  if (!cleaned) {
    return { ok: false, status: 400, error: 'Invalid permissions list.' };
  }

  const row = db
    .prepare(
      `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`
    )
    .get(targetUserId) as DbUserRow | undefined;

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
  db.prepare('UPDATE users SET permissions = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(cleaned),
    now,
    targetUserId
  );

  const updated = db
    .prepare(
      `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`
    )
    .get(targetUserId) as unknown as DbUserRow;

  return { ok: true, user: toPublicUser(updated) };
}

export function adminResetUserPassword(
  targetUserId: string,
  newPasswordRaw: unknown
): { ok: true } | { ok: false; status: number; error: string } {
  const pCheck = validatePassword(newPasswordRaw);
  if (!pCheck.ok) {
    return { ok: false, status: 400, error: pCheck.error };
  }

  const row = db
    .prepare('SELECT id, username_lower FROM users WHERE id = ?')
    .get(targetUserId) as { id: string; username_lower: string } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  if (ADMIN_USERNAMES.has(row.username_lower)) {
    return {
      ok: false,
      status: 403,
      error: 'Administrators must change their own password via Account Settings or Secrets.',
    };
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(pCheck.password),
    now,
    targetUserId
  );
  revokeUserSessions(targetUserId);

  return { ok: true };
}

export function adminDeleteUser(
  targetUserId: string,
  actingAdminId: string
): { ok: true } | { ok: false; status: number; error: string } {
  if (targetUserId === actingAdminId) {
    return { ok: false, status: 403, error: 'You cannot delete your own account.' };
  }

  const row = db
    .prepare('SELECT id, username_lower FROM users WHERE id = ?')
    .get(targetUserId) as { id: string; username_lower: string } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  if (ADMIN_USERNAMES.has(row.username_lower)) {
    return { ok: false, status: 403, error: 'Administrator accounts cannot be deleted.' };
  }

  revokeUserSessions(targetUserId);
  db.prepare('DELETE FROM users WHERE id = ?').run(targetUserId);
  return { ok: true };
}

export function updateUserLastRoute(
  userId: string,
  role: UserRole,
  rawRoute: unknown
): string {
  const safeRoute = sanitizeRouteForRole(rawRoute, role);
  db.prepare('UPDATE users SET last_route = ? WHERE id = ?').run(safeRoute, userId);
  return safeRoute;
}

export interface SavedProfileSummary {
  username: string;
  role: UserRole;
  status: UserStatus;
}

export function resolveSavedProfiles(usernamesInput: unknown): SavedProfileSummary[] {
  if (!Array.isArray(usernamesInput)) return [];
  const seen = new Set<string>();
  const results: SavedProfileSummary[] = [];

  for (const raw of usernamesInput.slice(0, 12)) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (!lower || seen.has(lower)) continue;
    seen.add(lower);

    const row = db
      .prepare('SELECT username, username_lower, status FROM users WHERE username_lower = ?')
      .get(lower) as { username: string; username_lower: string; status: string } | undefined;

    if (!row) continue;
    const role = resolveEffectiveRole(row.username_lower);
    const status: UserStatus =
      role === 'admin'
        ? 'active'
        : row.status === 'suspended' || row.status === 'banned'
          ? row.status
          : 'active';

    results.push({
      username: row.username,
      role,
      status,
    });
  }

  return results;
}
