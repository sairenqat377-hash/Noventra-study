export type UserRole = 'admin' | 'user';
export type UserStatus = 'active' | 'suspended' | 'banned';
export type UserPermission = 'games' | 'apps' | 'ai' | 'unblocker' | 'custom_links';

export const ALL_USER_PERMISSIONS: ReadonlyArray<{
  key: UserPermission;
  label: string;
}> = [
  { key: 'games', label: 'Games' },
  { key: 'apps', label: 'Apps' },
  { key: 'ai', label: 'AI' },
  { key: 'unblocker', label: 'Unblocker' },
  { key: 'custom_links', label: 'Custom Links' },
];

export interface AuthUser {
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

export interface SavedProfile {
  username: string;
  role: UserRole;
  status: UserStatus;
}

export interface AdminUserSummary {
  total: number;
  active: number;
  suspended: number;
  banned: number;
  admins: number;
}
