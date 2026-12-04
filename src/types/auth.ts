export type SystemRoleId = 'owner' | 'admin' | 'special' | 'user';
export type UserRole = SystemRoleId | (string & {});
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

export const ALL_USER_PERMISSIONS: ReadonlyArray<{
  key: UserPermission;
  label: string;
  isSpecial?: boolean;
}> = [
  { key: 'games', label: 'Games' },
  { key: 'apps', label: 'Apps' },
  { key: 'ai', label: 'AI' },
  { key: 'unblocker', label: 'Unblocker' },
  { key: 'custom_links', label: 'Custom Links' },
  { key: 'special_themes', label: 'Cosmic Themes', isSpecial: true },
  { key: 'special_fx', label: 'VIP Flair & Glow', isSpecial: true },
  { key: 'special_shortcuts', label: '16-Slot Dock & Pins', isSpecial: true },
  { key: 'special_theater', label: 'Cloaker & Theater', isSpecial: true },
  { key: 'special_gateway', label: 'Roulette & Tab Presets', isSpecial: true },
];

export interface RoleDefinition {
  id: string;
  name: string;
  color: string;
  permissions: UserPermission[];
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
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

export interface SavedProfile {
  username: string;
  role: UserRole;
  roleName: string;
  roleColor: string;
  status: UserStatus;
}

export interface AdminUserSummary {
  total: number;
  active: number;
  suspended: number;
  banned: number;
  owners: number;
  admins: number;
}
