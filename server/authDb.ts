import { createClient, type Client, type Row } from '@libsql/client';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type UserRole = string;
export type UserStatus = 'active' | 'suspended' | 'banned';
export type UserPermission =
  | 'games'
  | 'apps'
  | 'ai'
  | 'unblocker'
  | 'custom_links'
  | 'special_themes'
  | 'special_fx'
  | 'special_shortcuts'
  | 'special_theater'
  | 'special_gateway';

export const OWNER_ROLE_ID = 'owner';
export const ADMIN_ROLE_ID = 'admin';
export const SPECIAL_ROLE_ID = 'special';
export const USER_ROLE_ID = 'user';

export const OWNER_ROLE_NAME = 'OWNER';
export const OWNER_ROLE_COLOR = '#EAB308';
export const ADMIN_ROLE_NAME = 'ADMIN';
export const ADMIN_ROLE_COLOR = '#DC2626';
export const SPECIAL_ROLE_NAME = 'SPECIAL';
export const SPECIAL_ROLE_COLOR = '#06B6D4';
export const USER_ROLE_NAME = 'MEMBER';
export const USER_ROLE_COLOR = '#10B981';

export const ALL_PERMISSIONS: readonly UserPermission[] = [
  'games',
  'apps',
  'ai',
  'unblocker',
  'custom_links',
  'special_themes',
  'special_fx',
  'special_shortcuts',
  'special_theater',
  'special_gateway',
];

export const DEFAULT_USER_PERMISSIONS: UserPermission[] = [
  'games',
  'apps',
  'ai',
  'unblocker',
  'custom_links',
];

export const SPECIAL_DEFAULT_PERMISSIONS: UserPermission[] = [...ALL_PERMISSIONS];

// Designated founding Owner accounts that always hold OWNER authority.
export const OWNER_USERNAMES = new Set<string>(['sairenqat377', 'mohamadqatlish']);
export const ADMIN_USERNAMES = OWNER_USERNAMES;

export interface RoleDefinition {
  id: string;
  name: string;
  color: string;
  permissions: UserPermission[];
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  username: string;
  role: UserRole;
  roleName: string;
  roleColor: string;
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

function createDbClient(): {
  client: Client;
  isPersistentRemote: boolean;
  isCustomPersistentPath: boolean;
} {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoAuthToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (tursoUrl) {
    return {
      client: createClient({
        url: tursoUrl,
        ...(tursoAuthToken ? { authToken: tursoAuthToken } : {}),
      }),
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

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  return {
    client: createClient({ url: `file:${dbPath}` }),
    isPersistentRemote: false,
    isCustomPersistentPath,
  };
}

const { client, isPersistentRemote, isCustomPersistentPath } = createDbClient();

if ((process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') && !isCustomPersistentPath) {
  console.warn(
    '[Noventra] Warning: Neither TURSO_DATABASE_URL nor NOVENTRA_DATA_DIR is set. Using ephemeral local SQLite storage; configure Turso (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN) or a persistent volume so user accounts survive restarts.'
  );
}

let initPromise: Promise<void> | null = null;

async function ensureRolesSeeded(): Promise<void> {
  const now = new Date().toISOString();
  const defaults: Array<{
    id: string;
    name: string;
    color: string;
    permissions: UserPermission[];
  }> = [
    {
      id: OWNER_ROLE_ID,
      name: OWNER_ROLE_NAME,
      color: OWNER_ROLE_COLOR,
      permissions: [...ALL_PERMISSIONS],
    },
    {
      id: ADMIN_ROLE_ID,
      name: ADMIN_ROLE_NAME,
      color: ADMIN_ROLE_COLOR,
      permissions: [...DEFAULT_USER_PERMISSIONS],
    },
    {
      id: SPECIAL_ROLE_ID,
      name: SPECIAL_ROLE_NAME,
      color: SPECIAL_ROLE_COLOR,
      permissions: [...SPECIAL_DEFAULT_PERMISSIONS],
    },
    {
      id: USER_ROLE_ID,
      name: USER_ROLE_NAME,
      color: USER_ROLE_COLOR,
      permissions: [...DEFAULT_USER_PERMISSIONS],
    },
  ];

  for (const role of defaults) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO roles (id, name, color, permissions, is_system, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?)`,
      args: [role.id, role.name, role.color, JSON.stringify(role.permissions), now, now],
    });
  }

  // Enforce immutable branding & full access for OWNER and red color for ADMIN
  await client.execute({
    sql: `UPDATE roles SET name = ?, color = ?, permissions = ?, is_system = 1 WHERE id = ?`,
    args: [OWNER_ROLE_NAME, OWNER_ROLE_COLOR, JSON.stringify(ALL_PERMISSIONS), OWNER_ROLE_ID],
  });
  await client.execute({
    sql: `UPDATE roles SET name = ?, color = ?, is_system = 1 WHERE id = ?`,
    args: [ADMIN_ROLE_NAME, ADMIN_ROLE_COLOR, ADMIN_ROLE_ID],
  });
}

async function migrateUsersTableIfNeeded(): Promise<void> {
  const tableInfo = await client.execute(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
  );
  const existingSql = tableInfo.rows[0]?.sql ? String(tableInfo.rows[0].sql) : '';

  if (!existingSql) {
    await client.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        username_lower TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned')),
        permissions TEXT NOT NULL DEFAULT '["games","apps","ai","unblocker","custom_links"]',
        last_route TEXT DEFAULT 'noventra://newtab',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_login_at TEXT
      );
    `);
    return;
  }

  try {
    await client.execute(`ALTER TABLE users ADD COLUMN last_route TEXT DEFAULT 'noventra://newtab';`);
  } catch {
    // Column already exists
  }

  // Remove legacy CHECK (role IN ('admin', 'user')) constraint so custom roles and 'owner' are allowed
  if (/check\s*\(\s*role\s+in/i.test(existingSql)) {
    await client.execute('PRAGMA foreign_keys = OFF;');
    try {
      await client.execute('DROP TABLE IF EXISTS users_migrated;');
      await client.execute(`
        CREATE TABLE users_migrated (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          username_lower TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user',
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned')),
          permissions TEXT NOT NULL DEFAULT '["games","apps","ai","unblocker","custom_links"]',
          last_route TEXT DEFAULT 'noventra://newtab',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          last_login_at TEXT
        );
      `);
      await client.execute(`
        INSERT INTO users_migrated (
          id, username, username_lower, password_hash, role, status, permissions, last_route, created_at, updated_at, last_login_at
        )
        SELECT
          id, username, username_lower, password_hash, role, status, permissions, last_route, created_at, updated_at, last_login_at
        FROM users;
      `);
      await client.execute('DROP TABLE users;');
      await client.execute('ALTER TABLE users_migrated RENAME TO users;');
    } finally {
      await client.execute('PRAGMA foreign_keys = ON;');
    }
  }
}

async function runOwnerRoleMigrationIfNeeded(): Promise<void> {
  const meta = await client.execute({
    sql: 'SELECT value FROM app_meta WHERE key = ?',
    args: ['owner_role_migration_v1'],
  });
  const done = meta.rows[0]?.value === 'done';
  const now = new Date().toISOString();

  if (!done) {
    // Migrate ALL existing ADMIN accounts to OWNER as requested
    await client.execute({
      sql: `UPDATE users
            SET role = ?, status = 'active', permissions = ?, updated_at = ?
            WHERE role = 'admin' OR username_lower IN ('sairenqat377', 'mohamadqatlish')`,
      args: [OWNER_ROLE_ID, JSON.stringify(ALL_PERMISSIONS), now],
    });
    await client.execute({
      sql: `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('owner_role_migration_v1', 'done')`,
      args: [],
    });
  } else {
    // Always ensure designated owner accounts keep OWNER status
    await client.execute({
      sql: `UPDATE users
            SET role = ?, status = 'active', permissions = ?
            WHERE username_lower IN ('sairenqat377', 'mohamadqatlish') AND role != ?`,
      args: [OWNER_ROLE_ID, JSON.stringify(ALL_PERMISSIONS), OWNER_ROLE_ID],
    });
  }
}

async function initializeDatabase(): Promise<void> {
  if (!isPersistentRemote) {
    await client.execute('PRAGMA journal_mode = WAL;');
    await client.execute('PRAGMA synchronous = NORMAL;');
    await client.execute('PRAGMA busy_timeout = 5000;');
  }
  await client.execute('PRAGMA foreign_keys = ON;');

  await client.execute(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      permissions TEXT NOT NULL,
      is_system INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  await ensureRolesSeeded();
  await migrateUsersTableIfNeeded();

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

  await runOwnerRoleMigrationIfNeeded();
  await syncEnvConfiguredOwnersInternal();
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
  if (isPersistentRemote) return { mode: 'turso' };
  if (isCustomPersistentPath) return { mode: 'local-persistent' };
  return { mode: 'local-ephemeral' };
}

export async function closeAuthDb(): Promise<void> {
  try {
    if (!isPersistentRemote) {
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

function parseRolePermissionsJson(raw: unknown): UserPermission[] {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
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

function rowToRoleDefinition(row: Row): RoleDefinition {
  const id = String(row.id);
  if (id === OWNER_ROLE_ID) {
    return {
      id,
      name: OWNER_ROLE_NAME,
      color: OWNER_ROLE_COLOR,
      permissions: [...ALL_PERMISSIONS],
      isSystem: true,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }
  if (id === ADMIN_ROLE_ID) {
    return {
      id,
      name: ADMIN_ROLE_NAME,
      color: ADMIN_ROLE_COLOR,
      permissions: parseRolePermissionsJson(row.permissions),
      isSystem: true,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }
  return {
    id,
    name: String(row.name),
    color: sanitizeHexColor(row.color) || USER_ROLE_COLOR,
    permissions: parseRolePermissionsJson(row.permissions),
    isSystem: Number(row.is_system) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

async function loadRolesMapInternal(): Promise<Map<string, RoleDefinition>> {
  const res = await client.execute(
    'SELECT id, name, color, permissions, is_system, created_at, updated_at FROM roles ORDER BY is_system DESC, created_at ASC'
  );
  const map = new Map<string, RoleDefinition>();
  for (const row of res.rows) {
    const def = rowToRoleDefinition(row);
    map.set(def.id, def);
  }
  return map;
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

export function isOwnerUsername(username: string): boolean {
  return OWNER_USERNAMES.has(username.trim().toLowerCase());
}

export function isAdminUsername(username: string): boolean {
  return isOwnerUsername(username);
}

function getEnvOwnerPassword(usernameLower: string): string | null {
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

export function isOwnerSetupConfigured(): boolean {
  return Boolean(process.env.OWNER_SETUP_KEY?.trim());
}

function verifyOwnerSetupKey(rawKey: unknown): boolean {
  const expected = process.env.OWNER_SETUP_KEY?.trim();
  if (!expected || typeof rawKey !== 'string') return false;
  const provided = rawKey.trim();
  if (!provided) return false;
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export function sanitizeHexColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^#[0-9A-Fa-f]{6}$/.test(trimmed)) return null;
  return trimmed.toUpperCase();
}

export function validateRoleName(raw: unknown): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Role name is required.' };
  }
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 24) {
    return { ok: false, error: 'Role name must be between 2 and 24 characters.' };
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(name)) {
    return {
      ok: false,
      error: 'Role name may only contain letters, numbers, spaces, underscores, and hyphens.',
    };
  }
  return { ok: true, name };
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
  if (trimmed === 'noventra://admin' && role !== OWNER_ROLE_ID) {
    return 'noventra://newtab';
  }
  if (trimmed === 'noventra://staff' && role !== OWNER_ROLE_ID && role !== ADMIN_ROLE_ID) {
    return 'noventra://newtab';
  }
  return trimmed;
}

function resolveEffectiveRoleDef(
  row: { username_lower: string; role: string },
  rolesMap: Map<string, RoleDefinition>
): RoleDefinition {
  if (OWNER_USERNAMES.has(row.username_lower) || row.role === OWNER_ROLE_ID) {
    return (
      rolesMap.get(OWNER_ROLE_ID) || {
        id: OWNER_ROLE_ID,
        name: OWNER_ROLE_NAME,
        color: OWNER_ROLE_COLOR,
        permissions: [...ALL_PERMISSIONS],
        isSystem: true,
        createdAt: '',
        updatedAt: '',
      }
    );
  }
  const matched = rolesMap.get(row.role);
  if (matched) return matched;
  return (
    rolesMap.get(USER_ROLE_ID) || {
      id: USER_ROLE_ID,
      name: USER_ROLE_NAME,
      color: USER_ROLE_COLOR,
      permissions: [...DEFAULT_USER_PERMISSIONS],
      isSystem: true,
      createdAt: '',
      updatedAt: '',
    }
  );
}

function toPublicUser(row: DbUserRow, rolesMap: Map<string, RoleDefinition>): PublicUser {
  const roleDef = resolveEffectiveRoleDef(row, rolesMap);
  const status: UserStatus =
    roleDef.id === OWNER_ROLE_ID
      ? 'active'
      : row.status === 'suspended' || row.status === 'banned'
        ? row.status
        : 'active';

  return {
    id: row.id,
    username: row.username,
    role: roleDef.id,
    roleName: roleDef.name,
    roleColor: roleDef.color,
    status,
    permissions:
      roleDef.id === OWNER_ROLE_ID ? [...ALL_PERMISSIONS] : [...roleDef.permissions],
    lastRoute: sanitizeRouteForRole(row.last_route, roleDef.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

export function validateUsername(
  raw: unknown
): { ok: true; username: string; lower: string } | { ok: false; error: string } {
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

export function validatePassword(
  raw: unknown
): { ok: true; password: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Password is required.' };
  }
  if (raw.length < 8 || raw.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }
  return { ok: true, password: raw };
}

async function syncEnvConfiguredOwnersInternal(): Promise<void> {
  const now = new Date().toISOString();
  for (const ownerName of OWNER_USERNAMES) {
    const envPwd = getEnvOwnerPassword(ownerName);
    if (!envPwd) continue;

    const res = await client.execute({
      sql: 'SELECT id FROM users WHERE username_lower = ?',
      args: [ownerName],
    });
    const existingId = res.rows[0]?.id ? String(res.rows[0].id) : null;

    if (!existingId) {
      await client.execute({
        sql: `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          ownerName,
          ownerName,
          hashPassword(envPwd),
          OWNER_ROLE_ID,
          JSON.stringify(ALL_PERMISSIONS),
          now,
          now,
        ],
      });
    } else {
      await client.execute({
        sql: `UPDATE users
              SET role = ?, status = 'active', permissions = ?, password_hash = ?, updated_at = ?
              WHERE id = ?`,
        args: [OWNER_ROLE_ID, JSON.stringify(ALL_PERMISSIONS), hashPassword(envPwd), now, existingId],
      });
    }
  }
}

export async function syncEnvConfiguredAdmins(): Promise<void> {
  await ensureDbReady();
  await syncEnvConfiguredOwnersInternal();
}

export async function getUnclaimedAdminUsernames(): Promise<string[]> {
  await ensureDbReady();
  const unclaimed: string[] = [];
  for (const ownerName of OWNER_USERNAMES) {
    if (getEnvOwnerPassword(ownerName)) continue;
    const res = await client.execute({
      sql: 'SELECT id FROM users WHERE username_lower = ?',
      args: [ownerName],
    });
    if (res.rows.length === 0) unclaimed.push(ownerName);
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

  const rolesMap = await loadRolesMapInternal();
  const pub = toPublicUser(row, rolesMap);

  if (pub.role !== OWNER_ROLE_ID && row.status !== 'active') {
    await client.execute({
      sql: 'DELETE FROM sessions WHERE user_id = ?',
      args: [row.id],
    });
    return {
      user: pub,
      statusError:
        row.status === 'banned'
          ? 'This account has been banned.'
          : 'This account has been suspended.',
    };
  }

  return { user: pub };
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

  if (OWNER_USERNAMES.has(uCheck.lower)) {
    return { ok: false, status: 409, error: 'That username is already taken.' };
  }

  const existing = await client.execute({
    sql: 'SELECT id FROM users WHERE username_lower = ?',
    args: [uCheck.lower],
  });
  if (existing.rows.length > 0) {
    return { ok: false, status: 409, error: 'That username is already taken.' };
  }

  const rolesMap = await loadRolesMapInternal();
  const memberRole = rolesMap.get(USER_ROLE_ID);
  const memberPermissions = memberRole ? memberRole.permissions : DEFAULT_USER_PERMISSIONS;

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const passwordHash = hashPassword(pCheck.password);

  try {
    await client.execute({
      sql: `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at, last_login_at)
            VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      args: [
        id,
        uCheck.username,
        uCheck.lower,
        passwordHash,
        USER_ROLE_ID,
        JSON.stringify(memberPermissions),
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

  return { ok: true, user: toPublicUser(rowToDbUser(created.rows[0]), rolesMap) };
}

export async function claimAdminAccount(
  usernameRaw: unknown,
  setupKeyRaw: unknown,
  passwordRaw: unknown
): Promise<{ ok: true; user: PublicUser } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  if (!isOwnerSetupConfigured()) {
    return {
      ok: false,
      status: 403,
      error: 'Owner Setup is disabled until OWNER_SETUP_KEY is configured on the server.',
    };
  }

  if (!verifyOwnerSetupKey(setupKeyRaw)) {
    return {
      ok: false,
      status: 403,
      error: 'Invalid owner setup credentials.',
    };
  }

  const uCheck = validateUsername(usernameRaw);
  if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };

  const pCheck = validatePassword(passwordRaw);
  if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

  if (!OWNER_USERNAMES.has(uCheck.lower)) {
    return {
      ok: false,
      status: 403,
      error: 'Invalid owner setup credentials.',
    };
  }

  if (getEnvOwnerPassword(uCheck.lower)) {
    return {
      ok: false,
      status: 409,
      error: 'This owner account is already configured via environment secrets.',
    };
  }

  const existing = await client.execute({
    sql: 'SELECT id FROM users WHERE username_lower = ?',
    args: [uCheck.lower],
  });
  if (existing.rows.length > 0) {
    return {
      ok: false,
      status: 409,
      error: 'This owner account has already been claimed. Please sign in.',
    };
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const passwordHash = hashPassword(pCheck.password);

  try {
    await client.execute({
      sql: `INSERT INTO users (id, username, username_lower, password_hash, role, status, permissions, created_at, updated_at, last_login_at)
            VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      args: [
        id,
        uCheck.lower,
        uCheck.lower,
        passwordHash,
        OWNER_ROLE_ID,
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
      error: 'This owner account has already been claimed. Please sign in.',
    };
  }

  const rolesMap = await loadRolesMapInternal();
  const created = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [id],
  });

  return { ok: true, user: toPublicUser(rowToDbUser(created.rows[0]), rolesMap) };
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
  const rolesMap = await loadRolesMapInternal();

  const envOwnerPwd = getEnvOwnerPassword(uCheck.lower);
  if (envOwnerPwd && OWNER_USERNAMES.has(uCheck.lower)) {
    const expectedBuf = Buffer.from(envOwnerPwd, 'utf8');
    const actualBuf = Buffer.from(passwordRaw, 'utf8');
    const matches =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    if (!matches) {
      return { ok: false, status: 401, error: 'Invalid username or password.' };
    }
    await syncEnvConfiguredOwnersInternal();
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
    return { ok: true, user: toPublicUser(synced, rolesMap) };
  }

  if (!row) {
    verifyPassword(passwordRaw, DUMMY_PASSWORD_HASH);
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }

  const valid = verifyPassword(passwordRaw, row.password_hash);
  if (!valid) {
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }

  const pub = toPublicUser(row, rolesMap);
  if (pub.role !== OWNER_ROLE_ID) {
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

  return { ok: true, user: toPublicUser(row, rolesMap) };
}

export async function changeOwnPassword(
  userId: string,
  usernameLower: string,
  currentPasswordRaw: unknown,
  newPasswordRaw: unknown
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  if (getEnvOwnerPassword(usernameLower)) {
    return {
      ok: false,
      status: 400,
      error: 'This owner password is managed via environment secrets.',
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

export async function listAllRoles(): Promise<RoleDefinition[]> {
  await ensureDbReady();
  const map = await loadRolesMapInternal();
  return Array.from(map.values());
}

export async function createCustomRole(
  nameRaw: unknown,
  colorRaw: unknown,
  permissionsRaw: unknown
): Promise<{ ok: true; role: RoleDefinition } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const nameCheck = validateRoleName(nameRaw);
  if (!nameCheck.ok) return { ok: false, status: 400, error: nameCheck.error };

  const upperName = nameCheck.name.toUpperCase();
  if (upperName === OWNER_ROLE_NAME || upperName === ADMIN_ROLE_NAME) {
    return { ok: false, status: 400, error: `"${upperName}" is a reserved system role name.` };
  }

  const hex = sanitizeHexColor(colorRaw);
  if (!hex) {
    return { ok: false, status: 400, error: 'Choose a valid hex color (e.g. #3B82F6).' };
  }

  const permissions = sanitizePermissionsInput(permissionsRaw);
  if (!permissions) {
    return { ok: false, status: 400, error: 'Invalid permissions selection.' };
  }

  const rolesMap = await loadRolesMapInternal();
  for (const existing of rolesMap.values()) {
    if (existing.name.toUpperCase() === upperName) {
      return { ok: false, status: 409, error: 'A role with that name already exists.' };
    }
  }

  const id = `role_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  await client.execute({
    sql: `INSERT INTO roles (id, name, color, permissions, is_system, created_at, updated_at)
          VALUES (?, ?, ?, ?, 0, ?, ?)`,
    args: [id, nameCheck.name, hex, JSON.stringify(permissions), now, now],
  });

  return {
    ok: true,
    role: {
      id,
      name: nameCheck.name,
      color: hex,
      permissions,
      isSystem: false,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function updateRoleConfig(
  roleId: string,
  updates: { name?: unknown; color?: unknown; permissions?: unknown }
): Promise<{ ok: true; role: RoleDefinition } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const rolesMap = await loadRolesMapInternal();
  const existing = rolesMap.get(roleId);
  if (!existing) {
    return { ok: false, status: 404, error: 'Role not found.' };
  }

  if (roleId === OWNER_ROLE_ID) {
    return {
      ok: false,
      status: 403,
      error: 'The OWNER role must remain yellow, named OWNER, and keep all privileges.',
    };
  }

  let nextName = existing.name;
  let nextColor = existing.color;
  let nextPermissions = existing.permissions;

  if (roleId === ADMIN_ROLE_ID) {
    if (typeof updates.name === 'string' && updates.name.trim().toUpperCase() !== ADMIN_ROLE_NAME) {
      return {
        ok: false,
        status: 400,
        error: 'The ADMIN role name must remain ADMIN.',
      };
    }
    if (updates.color !== undefined) {
      const candidateHex = sanitizeHexColor(updates.color);
      if (!candidateHex || candidateHex !== ADMIN_ROLE_COLOR) {
        return {
          ok: false,
          status: 400,
          error: 'The ADMIN role must always stay red.',
        };
      }
    }
    nextName = ADMIN_ROLE_NAME;
    nextColor = ADMIN_ROLE_COLOR;
  } else {
    if (updates.name !== undefined) {
      const nameCheck = validateRoleName(updates.name);
      if (!nameCheck.ok) return { ok: false, status: 400, error: nameCheck.error };
      const upper = nameCheck.name.toUpperCase();
      if (upper === OWNER_ROLE_NAME || upper === ADMIN_ROLE_NAME) {
        return { ok: false, status: 400, error: `"${upper}" is a reserved system role name.` };
      }
      for (const other of rolesMap.values()) {
        if (other.id !== roleId && other.name.toUpperCase() === upper) {
          return { ok: false, status: 409, error: 'Another role already uses that name.' };
        }
      }
      nextName = nameCheck.name;
    }

    if (updates.color !== undefined) {
      const hex = sanitizeHexColor(updates.color);
      if (!hex) {
        return { ok: false, status: 400, error: 'Choose a valid hex color (e.g. #3B82F6).' };
      }
      nextColor = hex;
    }
  }

  if (updates.permissions !== undefined) {
    const cleaned = sanitizePermissionsInput(updates.permissions);
    if (!cleaned) {
      return { ok: false, status: 400, error: 'Invalid permissions selection.' };
    }
    nextPermissions = cleaned;
  }

  const now = new Date().toISOString();
  await client.execute({
    sql: 'UPDATE roles SET name = ?, color = ?, permissions = ?, updated_at = ? WHERE id = ?',
    args: [nextName, nextColor, JSON.stringify(nextPermissions), now, roleId],
  });

  await client.execute({
    sql: 'UPDATE users SET permissions = ?, updated_at = ? WHERE role = ?',
    args: [JSON.stringify(nextPermissions), now, roleId],
  });

  return {
    ok: true,
    role: {
      ...existing,
      name: nextName,
      color: nextColor,
      permissions: nextPermissions,
      updatedAt: now,
    },
  };
}

export async function deleteCustomRole(
  roleId: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const rolesMap = await loadRolesMapInternal();
  const existing = rolesMap.get(roleId);
  if (!existing) {
    return { ok: false, status: 404, error: 'Role not found.' };
  }
  if (
    existing.isSystem ||
    roleId === OWNER_ROLE_ID ||
    roleId === ADMIN_ROLE_ID ||
    roleId === SPECIAL_ROLE_ID ||
    roleId === USER_ROLE_ID
  ) {
    return { ok: false, status: 403, error: 'System roles cannot be deleted.' };
  }

  const fallbackMember = rolesMap.get(USER_ROLE_ID);
  const fallbackPerms = fallbackMember ? fallbackMember.permissions : DEFAULT_USER_PERMISSIONS;
  const now = new Date().toISOString();

  await client.execute({
    sql: 'UPDATE users SET role = ?, permissions = ?, updated_at = ? WHERE role = ?',
    args: [USER_ROLE_ID, JSON.stringify(fallbackPerms), now, roleId],
  });

  await client.execute({
    sql: 'DELETE FROM roles WHERE id = ? AND is_system = 0',
    args: [roleId],
  });

  return { ok: true };
}

export async function ownerAssignUserRole(
  targetUserId: string,
  roleIdRaw: unknown,
  actingUser: PublicUser
): Promise<{ ok: true; user: PublicUser } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  if (actingUser.role !== OWNER_ROLE_ID) {
    return { ok: false, status: 403, error: 'Only the OWNER can assign roles.' };
  }
  if (typeof roleIdRaw !== 'string' || !roleIdRaw.trim()) {
    return { ok: false, status: 400, error: 'A target role is required.' };
  }
  const roleId = roleIdRaw.trim();

  if (roleId === OWNER_ROLE_ID) {
    return {
      ok: false,
      status: 403,
      error: 'OWNER privileges are protected and cannot be assigned casually to other accounts.',
    };
  }

  const rolesMap = await loadRolesMapInternal();
  const targetRole = rolesMap.get(roleId);
  if (!targetRole) {
    return { ok: false, status: 404, error: 'Selected role does not exist.' };
  }

  const res = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });
  const row = res.rows[0] ? rowToDbUser(res.rows[0]) : undefined;
  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  if (OWNER_USERNAMES.has(row.username_lower) || row.role === OWNER_ROLE_ID || row.id === actingUser.id) {
    return {
      ok: false,
      status: 403,
      error: 'OWNER accounts are protected and cannot be demoted.',
    };
  }

  const now = new Date().toISOString();
  await client.execute({
    sql: 'UPDATE users SET role = ?, permissions = ?, updated_at = ? WHERE id = ?',
    args: [targetRole.id, JSON.stringify(targetRole.permissions), now, targetUserId],
  });

  const updatedRes = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });
  return { ok: true, user: toPublicUser(rowToDbUser(updatedRes.rows[0]), rolesMap) };
}

export async function listAllUsersForAdmin(
  searchQuery = '',
  statusFilter: 'all' | UserStatus = 'all',
  actingUser?: PublicUser
): Promise<{
  users: PublicUser[];
  roles: RoleDefinition[];
  summary: {
    total: number;
    active: number;
    suspended: number;
    banned: number;
    owners: number;
    admins: number;
  };
}> {
  await ensureDbReady();
  const callerIsOwner = actingUser?.role === OWNER_ROLE_ID;
  const rolesMap = await loadRolesMapInternal();
  const allRes = await client.execute(
    `SELECT ${USER_SELECT_COLS} FROM users ORDER BY created_at DESC`
  );
  const allRows = allRes.rows.map(rowToDbUser);

  const summary = {
    total: 0,
    active: 0,
    suspended: 0,
    banned: 0,
    owners: 0,
    admins: 0,
  };

  for (const r of allRows) {
    const pub = toPublicUser(r, rolesMap);
    if (!callerIsOwner && pub.role === OWNER_ROLE_ID) continue;
    summary.total++;
    if (pub.role === OWNER_ROLE_ID) summary.owners++;
    else if (pub.role === ADMIN_ROLE_ID) summary.admins++;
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
    .map((r) => toPublicUser(r, rolesMap))
    .filter((u) => (callerIsOwner ? true : u.role !== OWNER_ROLE_ID))
    .filter((u) => (statusFilter === 'all' ? true : u.status === statusFilter));

  const roles = Array.from(rolesMap.values()).filter((r) =>
    callerIsOwner ? true : r.id !== OWNER_ROLE_ID
  );

  return { users, roles, summary };
}

export async function adminUpdateUserStatus(
  targetUserId: string,
  nextStatus: UserStatus,
  actingUser: PublicUser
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

  const rolesMap = await loadRolesMapInternal();
  const targetPub = toPublicUser(row, rolesMap);

  if (targetPub.role === OWNER_ROLE_ID || OWNER_USERNAMES.has(row.username_lower)) {
    return { ok: false, status: 403, error: 'OWNER accounts cannot be suspended or banned.' };
  }

  if (targetPub.role === ADMIN_ROLE_ID && actingUser.role !== OWNER_ROLE_ID) {
    return { ok: false, status: 403, error: 'Only the OWNER can change ADMIN account status.' };
  }

  if (targetUserId === actingUser.id) {
    return { ok: false, status: 403, error: 'You cannot suspend or ban your own account.' };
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

  return { ok: true, user: toPublicUser(rowToDbUser(updatedRes.rows[0]), rolesMap) };
}

export async function adminUpdateUserPermissions(
  targetUserId: string,
  permissionsInput: unknown,
  actingUser: PublicUser
): Promise<{ ok: true; user: PublicUser } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  if (actingUser.role !== OWNER_ROLE_ID) {
    return { ok: false, status: 403, error: 'Only the OWNER can configure feature permissions.' };
  }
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

  const rolesMap = await loadRolesMapInternal();
  const targetPub = toPublicUser(row, rolesMap);

  if (targetPub.role === OWNER_ROLE_ID || OWNER_USERNAMES.has(row.username_lower)) {
    return {
      ok: false,
      status: 403,
      error: 'OWNER accounts always retain full permissions.',
    };
  }

  // Permissions are strictly driven by roles: update role permissions or suggest creating/assigning a custom role
  const outcome = await updateRoleConfig(targetPub.role, { permissions: cleaned });
  if (!outcome.ok) return outcome;

  const refreshedRoles = await loadRolesMapInternal();
  const updatedRes = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });

  return { ok: true, user: toPublicUser(rowToDbUser(updatedRes.rows[0]), refreshedRoles) };
}

export async function adminResetUserPassword(
  targetUserId: string,
  newPasswordRaw: unknown,
  actingUser: PublicUser
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  const pCheck = validatePassword(newPasswordRaw);
  if (!pCheck.ok) {
    return { ok: false, status: 400, error: pCheck.error };
  }

  const res = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });
  const row = res.rows[0] ? rowToDbUser(res.rows[0]) : undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  const rolesMap = await loadRolesMapInternal();
  const targetPub = toPublicUser(row, rolesMap);

  if (targetPub.role === OWNER_ROLE_ID || OWNER_USERNAMES.has(row.username_lower)) {
    return {
      ok: false,
      status: 403,
      error: 'OWNER accounts must change their own password via Account Settings or Secrets.',
    };
  }

  if (targetPub.role === ADMIN_ROLE_ID && actingUser.role !== OWNER_ROLE_ID) {
    return {
      ok: false,
      status: 403,
      error: 'Only the OWNER can reset an ADMIN account password.',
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
  actingUser: PublicUser
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  await ensureDbReady();
  if (targetUserId === actingUser.id) {
    return { ok: false, status: 403, error: 'You cannot delete your own account.' };
  }

  const res = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [targetUserId],
  });
  const row = res.rows[0] ? rowToDbUser(res.rows[0]) : undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'User not found.' };
  }

  const rolesMap = await loadRolesMapInternal();
  const targetPub = toPublicUser(row, rolesMap);

  if (targetPub.role === OWNER_ROLE_ID || OWNER_USERNAMES.has(row.username_lower)) {
    return { ok: false, status: 403, error: 'OWNER accounts cannot be deleted.' };
  }

  if (targetPub.role === ADMIN_ROLE_ID && actingUser.role !== OWNER_ROLE_ID) {
    return { ok: false, status: 403, error: 'Only the OWNER can delete an ADMIN account.' };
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
  roleName: string;
  roleColor: string;
  status: UserStatus;
}

export async function resolveSavedProfiles(usernamesInput: unknown): Promise<SavedProfileSummary[]> {
  if (!Array.isArray(usernamesInput)) return [];
  await ensureDbReady();
  const rolesMap = await loadRolesMapInternal();
  const seen = new Set<string>();
  const results: SavedProfileSummary[] = [];

  for (const raw of usernamesInput.slice(0, 12)) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (!lower || seen.has(lower)) continue;
    seen.add(lower);

    const res = await client.execute({
      sql: 'SELECT username, username_lower, role, status FROM users WHERE username_lower = ?',
      args: [lower],
    });
    const row = res.rows[0];

    if (!row) continue;
    const roleDef = resolveEffectiveRoleDef(
      { username_lower: String(row.username_lower), role: String(row.role) },
      rolesMap
    );
    // Never expose Owner accounts in public profile selection
    if (roleDef.id === OWNER_ROLE_ID || OWNER_USERNAMES.has(String(row.username_lower))) {
      continue;
    }
    const rawStatus = String(row.status);
    const status: UserStatus =
      roleDef.id === OWNER_ROLE_ID
        ? 'active'
        : rawStatus === 'suspended' || rawStatus === 'banned'
          ? rawStatus
          : 'active';

    results.push({
      username: String(row.username),
      role: roleDef.id,
      roleName: roleDef.name,
      roleColor: roleDef.color,
      status,
    });
  }

  return results;
}

let cachedProxyHmacKey: string | null = null;

async function getOrCreateProxyHmacKey(): Promise<string> {
  if (cachedProxyHmacKey) return cachedProxyHmacKey;
  await ensureDbReady();
  const res = await client.execute({
    sql: 'SELECT value FROM app_meta WHERE key = ?',
    args: ['proxy_hmac_key'],
  });
  const existing = res.rows[0]?.value ? String(res.rows[0].value) : '';
  if (existing && existing.length >= 32) {
    cachedProxyHmacKey = existing;
    return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  await client.execute({
    sql: `INSERT OR IGNORE INTO app_meta (key, value) VALUES ('proxy_hmac_key', ?)`,
    args: [generated],
  });
  const confirm = await client.execute({
    sql: 'SELECT value FROM app_meta WHERE key = ?',
    args: ['proxy_hmac_key'],
  });
  const finalKey = confirm.rows[0]?.value ? String(confirm.rows[0].value) : generated;
  cachedProxyHmacKey = finalKey;
  return finalKey;
}

export async function mintProxyTicket(userId: string): Promise<string> {
  const key = await getOrCreateProxyHmacKey();
  const expiresAt = Date.now() + 4 * 60 * 60 * 1000;
  const payload = `${userId}.${expiresAt}`;
  const sig = crypto.createHmac('sha256', key).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export async function verifyProxyTicket(rawTicket: unknown): Promise<PublicUser | null> {
  if (typeof rawTicket !== 'string' || !rawTicket) return null;
  const parts = rawTicket.split('.');
  if (parts.length !== 3) return null;
  const [userId, expStr, providedSig] = parts;
  if (!userId || !expStr || !providedSig) return null;
  const expiresAt = Number(expStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;

  const key = await getOrCreateProxyHmacKey();
  const payload = `${userId}.${expStr}`;
  const expectedSig = crypto.createHmac('sha256', key).update(payload).digest('base64url');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return null;

  const res = await client.execute({
    sql: `SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`,
    args: [userId],
  });
  const row = res.rows[0] ? rowToDbUser(res.rows[0]) : undefined;
  if (!row) return null;

  const rolesMap = await loadRolesMapInternal();
  const pub = toPublicUser(row, rolesMap);
  if (pub.role !== OWNER_ROLE_ID && row.status !== 'active') return null;
  return pub;
}
