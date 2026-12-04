import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Crown,
  KeyRound,
  Palette,
  PauseCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ALL_USER_PERMISSIONS,
  AdminUserSummary,
  AuthUser,
  RoleDefinition,
  UserPermission,
  UserStatus,
} from '../types/auth';
import {
  adminDeleteAccount,
  adminResetPassword,
  adminSetUserStatus,
  createCustomRoleApi,
  deleteCustomRoleApi,
  fetchAdminUsers,
  ownerAssignUserRoleApi,
  updateRoleApi,
} from '../utils/authApi';
import { getRoleDisplayProps, sanitizeUiHexColor } from './AccountSelectScreen';

interface AdminDashboardProps {
  currentUser: AuthUser;
  onSessionExpired: (message?: string) => void;
  onRolesOrUsersChanged?: () => void;
}

const PRESET_ROLE_COLORS = [
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#10B981',
  '#F97316',
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  onSessionExpired,
  onRolesOrUsersChanged,
}) => {
  const isOwner = currentUser.role === 'owner';

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [summary, setSummary] = useState<AdminUserSummary>({
    total: 0,
    active: 0,
    suspended: 0,
    banned: 0,
    owners: 0,
    admins: 0,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all');
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [busyRoleId, setBusyRoleId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AuthUser | null>(null);

  // Owner-only role creation & editing state
  const [rolePanelOpen, setRolePanelOpen] = useState(true);
  const [createRoleOpen, setCreateRoleOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('#3B82F6');
  const [newRolePermissions, setNewRolePermissions] = useState<UserPermission[]>([
    'games',
    'apps',
    'ai',
  ]);
  const [creatingRole, setCreatingRole] = useState(false);

  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [editRoleName, setEditRoleName] = useState('');
  const [editRoleColor, setEditRoleColor] = useState('#3B82F6');
  const [editRolePermissions, setEditRolePermissions] = useState<UserPermission[]>([]);
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<RoleDefinition | null>(null);

  const assignableRoles = useMemo(
    () => roles.filter((r) => r.id !== 'owner'),
    [roles]
  );

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchAdminUsers(searchQuery, statusFilter);
      setUsers(data.users);
      setRoles(data.roles || []);
      setSummary(data.summary);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load accounts.';
      if (msg.toLowerCase().includes('session') || msg.toLowerCase().includes('authentication')) {
        onSessionExpired(msg);
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, onSessionExpired]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadUsers();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  const handleStatusChange = async (user: AuthUser, nextStatus: UserStatus) => {
    try {
      setBusyUserId(user.id);
      setError(null);
      setNotice(null);
      const updated = await adminSetUserStatus(user.id, nextStatus);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(
        `${updated.username} is now ${
          nextStatus === 'active' ? 'active' : nextStatus === 'suspended' ? 'suspended' : 'banned'
        }.`
      );
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleAssignUserRole = async (user: AuthUser, nextRoleId: string) => {
    if (!isOwner || nextRoleId === user.role) return;
    try {
      setBusyUserId(user.id);
      setError(null);
      setNotice(null);
      const updated = await ownerAssignUserRoleApi(user.id, nextRoleId);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(`Assigned ${updated.roleName} role to ${updated.username}.`);
      onRolesOrUsersChanged?.();
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign role.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (resetPasswordInput.length < 8) {
      setResetError('New password must be at least 8 characters.');
      return;
    }

    try {
      setBusyUserId(resetTarget.id);
      await adminResetPassword(resetTarget.id, resetPasswordInput);
      const targetName = resetTarget.username;
      setResetTarget(null);
      setResetPasswordInput('');
      setNotice(`Password reset for ${targetName}. Existing sessions were signed out.`);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setBusyUserId(deleteTarget.id);
      setError(null);
      const targetName = deleteTarget.username;
      await adminDeleteAccount(deleteTarget.id);
      setDeleteTarget(null);
      setNotice(`Deleted account ${targetName}.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete account.');
      setDeleteTarget(null);
    } finally {
      setBusyUserId(null);
    }
  };

  const toggleNewRolePerm = (perm: UserPermission) => {
    setNewRolePermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const toggleEditRolePerm = (perm: UserPermission) => {
    setEditRolePermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    try {
      setCreatingRole(true);
      setError(null);
      setNotice(null);
      const created = await createCustomRoleApi({
        name: newRoleName,
        color: sanitizeUiHexColor(newRoleColor),
        permissions: newRolePermissions,
      });
      setNewRoleName('');
      setNewRoleColor('#3B82F6');
      setNewRolePermissions(['games', 'apps', 'ai']);
      setCreateRoleOpen(false);
      setNotice(`Created custom role "${created.name}".`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create custom role.');
    } finally {
      setCreatingRole(false);
    }
  };

  const startEditRole = (role: RoleDefinition) => {
    if (!isOwner || role.id === 'owner') return;
    setEditingRole(role);
    setEditRoleName(role.name);
    setEditRoleColor(role.color);
    setEditRolePermissions([...role.permissions]);
  };

  const handleSaveEditedRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !editingRole) return;
    try {
      setBusyRoleId(editingRole.id);
      setError(null);
      setNotice(null);
      const payload =
        editingRole.id === 'admin'
          ? { permissions: editRolePermissions }
          : {
              name: editRoleName,
              color: sanitizeUiHexColor(editRoleColor),
              permissions: editRolePermissions,
            };
      const updated = await updateRoleApi(editingRole.id, payload);
      setEditingRole(null);
      setNotice(`Updated role "${updated.name}" and synced user permissions.`);
      onRolesOrUsersChanged?.();
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setBusyRoleId(null);
    }
  };

  const handleConfirmDeleteRole = async () => {
    if (!isOwner || !deleteRoleTarget) return;
    try {
      setBusyRoleId(deleteRoleTarget.id);
      setError(null);
      const removedName = deleteRoleTarget.name;
      await deleteCustomRoleApi(deleteRoleTarget.id);
      setDeleteRoleTarget(null);
      setNotice(`Deleted custom role "${removedName}". Assigned users moved to MEMBER.`);
      onRolesOrUsersChanged?.();
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete role.');
      setDeleteRoleTarget(null);
    } finally {
      setBusyRoleId(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#FAF5FF] px-6 py-7 text-[#1E1033] dark:bg-[#140D24] dark:text-[#F3E8FF]">
      <div className="mx-auto max-w-[1200px]">
        {/* Header Zone */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9D5FF] pb-5 dark:border-[#2C1E4A]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#2E1065] dark:text-white">
                Owner Control Console
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-yellow-400/25 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-yellow-600 ring-1 ring-yellow-500/40 dark:bg-yellow-400/20 dark:text-yellow-300">
                <Crown className="h-3 w-3" />
                OWNER
              </span>
            </div>
            <p className="mt-1 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
              Signed in as <span className="font-semibold">{currentUser.username}</span> · Private Owner-only user, account, and role control
            </p>
          </div>

          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD6FE] bg-white px-3.5 py-2 text-xs font-semibold text-[#2E1065] transition-colors hover:bg-[#F3E8FF] disabled:opacity-50 whitespace-nowrap dark:border-[#3A2863] dark:bg-[#1E1433] dark:text-[#F3E8FF] dark:hover:bg-[#2A1D47]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Summary Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Accounts', value: summary.total, accent: '' },
            { label: 'Active', value: summary.active, accent: '' },
            { label: 'Suspended', value: summary.suspended, accent: '' },
            { label: 'Banned', value: summary.banned, accent: '' },
            {
              label: 'Owners',
              value: summary.owners,
              accent: 'text-yellow-500 dark:text-yellow-400',
            },
            {
              label: 'Admins',
              value: summary.admins,
              accent: 'text-red-600 dark:text-red-400',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[#DDD6FE] bg-white px-4 py-3 dark:border-[#34245C] dark:bg-[#1E1433]"
            >
              <div className="text-[11px] font-medium text-[#5B4B7A] dark:text-[#C4B5FD]">
                {stat.label}
              </div>
              <div
                className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                  stat.accent || 'text-[#2E1065] dark:text-white'
                }`}
              >
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#C4B5FD] bg-[#F3E8FF] px-4 py-2.5 text-xs font-medium text-[#4C1D95] dark:border-[#4C2E82] dark:bg-[#261942] dark:text-[#E9D5FF]">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* OWNER-ONLY Role Management Panel */}
        {isOwner && (
          <section
            aria-label="Owner Role Management"
            className="mt-5 rounded-xl border border-yellow-400/40 bg-white p-5 shadow-xs dark:border-yellow-500/30 dark:bg-[#1E1433]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-yellow-400/20 text-yellow-600 dark:bg-yellow-400/15 dark:text-yellow-400">
                  <Palette className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold text-[#2E1065] dark:text-white">
                    Role Management (OWNER Only)
                  </h2>
                  <p className="text-[11px] text-[#5B4B7A] dark:text-[#C4B5FD]">
                    Create custom roles, pick custom colors, configure feature access, and assign roles to users.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCreateRoleOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-bold text-[#1A1205] transition-colors hover:bg-yellow-300 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Custom Role
                </button>
                <button
                  type="button"
                  onClick={() => setRolePanelOpen((v) => !v)}
                  className="rounded-lg border border-[#DDD6FE] px-3 py-1.5 text-xs font-semibold text-[#4C1D95] hover:bg-[#F3E8FF] dark:border-[#3A2863] dark:text-[#DDD6FE] dark:hover:bg-[#2A1D47]"
                >
                  {rolePanelOpen ? 'Hide Roles' : 'Show Roles'}
                </button>
              </div>
            </div>

            {createRoleOpen && (
              <form
                onSubmit={handleCreateCustomRole}
                className="mt-4 rounded-xl border border-[#EDE9FE] bg-[#FAF5FF] p-4 dark:border-[#2F214F] dark:bg-[#140D24]"
              >
                <div className="text-xs font-bold text-[#2E1065] dark:text-white">
                  New Custom Role
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="new-role-name"
                      className="mb-1 block text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]"
                    >
                      Role Name
                    </label>
                    <input
                      id="new-role-name"
                      type="text"
                      value={newRoleName}
                      onChange={(e) => setNewRoleName(e.target.value)}
                      placeholder="e.g. VIP, Moderator, Student"
                      maxLength={24}
                      required
                      className="h-9 w-full rounded-lg border border-[#DDD6FE] bg-white px-3 text-xs outline-none focus:border-[#7C3AED] dark:border-[#3A2863] dark:bg-[#1E1433] dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="new-role-color"
                      className="mb-1 block text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]"
                    >
                      Role Color
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="new-role-color"
                        type="color"
                        value={sanitizeUiHexColor(newRoleColor)}
                        onChange={(e) => setNewRoleColor(e.target.value.toUpperCase())}
                        className="h-9 w-11 cursor-pointer rounded-lg border border-[#DDD6FE] bg-white p-0.5 dark:border-[#3A2863] dark:bg-[#1E1433]"
                      />
                      <input
                        type="text"
                        value={newRoleColor}
                        onChange={(e) => setNewRoleColor(e.target.value.toUpperCase())}
                        aria-label="Hex color code"
                        maxLength={7}
                        className="h-9 w-24 rounded-lg border border-[#DDD6FE] bg-white px-2.5 font-mono text-xs outline-none focus:border-[#7C3AED] dark:border-[#3A2863] dark:bg-[#1E1433] dark:text-white"
                      />
                      <div className="flex items-center gap-1">
                        {PRESET_ROLE_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setNewRoleColor(hex)}
                            aria-label={`Select color ${hex}`}
                            className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${
                              newRoleColor.toUpperCase() === hex
                                ? 'border-[#1E1033] dark:border-white'
                                : 'border-transparent'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1.5 text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                    Allowed Features & Permissions
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ALL_USER_PERMISSIONS.map((perm) => {
                      const active = newRolePermissions.includes(perm.key);
                      return (
                        <button
                          key={perm.key}
                          type="button"
                          onClick={() => toggleNewRolePerm(perm.key)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? perm.isSpecial
                                ? 'border-cyan-500 bg-cyan-600 text-white'
                                : 'border-[#7C3AED] bg-[#7C3AED] text-white'
                              : perm.isSpecial
                                ? 'border-cyan-500/30 bg-white text-cyan-700 dark:border-cyan-400/30 dark:bg-[#1E1433] dark:text-cyan-300'
                                : 'border-[#DDD6FE] bg-white text-[#5B4B7A] dark:border-[#3A2863] dark:bg-[#1E1433] dark:text-[#C4B5FD]'
                          }`}
                        >
                          {perm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateRoleOpen(false)}
                    className="rounded-lg border border-[#DDD6FE] px-3 py-1.5 text-xs font-medium hover:bg-[#F3E8FF] dark:border-[#3A2863] dark:hover:bg-[#2A1D47]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingRole}
                    className="rounded-lg bg-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                  >
                    {creatingRole ? 'Creating...' : 'Save Role'}
                  </button>
                </div>
              </form>
            )}

            {rolePanelOpen && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {roles.map((role) => {
                  const visual = getRoleDisplayProps(role.id, role.name, role.color);
                  const isRoleBusy = busyRoleId === role.id;
                  return (
                    <div
                      key={role.id}
                      className="flex flex-col justify-between rounded-xl border border-[#EDE9FE] bg-[#FAF5FF] p-3.5 dark:border-[#2F214F] dark:bg-[#140D24]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: visual.hex }}
                            />
                            <span
                              className={`text-xs font-extrabold uppercase tracking-wider ${visual.textClass}`}
                              style={visual.textClass ? undefined : { color: visual.hex }}
                            >
                              {visual.label}
                            </span>
                            {role.isSystem && (
                              <span className="rounded bg-[#EDE9FE] px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#5B4B7A] dark:bg-[#2B1B4A] dark:text-[#C4B5FD]">
                                System
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {role.id !== 'owner' ? (
                              <button
                                type="button"
                                disabled={isRoleBusy}
                                onClick={() => startEditRole(role)}
                                title={`Edit ${visual.label}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[#DDD6FE] bg-white px-2 py-1 text-[11px] font-semibold text-[#4C1D95] hover:bg-[#F3E8FF] disabled:opacity-50 dark:border-[#3A2863] dark:bg-[#1E1433] dark:text-[#DDD6FE] dark:hover:bg-[#2A1D47]"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                            ) : (
                              <span className="text-[10px] font-medium text-yellow-600 dark:text-yellow-400">
                                Locked
                              </span>
                            )}
                            {!role.isSystem && (
                              <button
                                type="button"
                                disabled={isRoleBusy}
                                onClick={() => setDeleteRoleTarget(role)}
                                aria-label={`Delete role ${role.name}`}
                                className="rounded-md p-1 text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-50 dark:text-[#F87171] dark:hover:bg-[#2A1215]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {ALL_USER_PERMISSIONS.map((perm) => {
                            const has =
                              role.id === 'owner' || role.permissions.includes(perm.key);
                            return (
                              <span
                                key={perm.key}
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  has
                                    ? perm.isSpecial
                                      ? 'bg-cyan-500/15 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300'
                                      : 'bg-[#EDE9FE] text-[#4C1D95] dark:bg-[#2B1B4A] dark:text-[#E9D5FF]'
                                    : 'bg-transparent text-[#9CA3AF] line-through dark:text-[#6B5B8A]'
                                }`}
                              >
                                {perm.label}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Filter & Search Toolbar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7C3AED] dark:text-[#C084FC]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search users by username..."
              aria-label="Search users by username"
              className="h-9.5 w-full rounded-lg border border-[#DDD6FE] bg-white pr-3 pl-9 text-xs text-[#1E1033] outline-none focus:border-[#7C3AED] dark:border-[#34245C] dark:bg-[#1E1433] dark:text-white"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#EDE9FE] p-1 dark:bg-[#1E1433]">
            {(['all', 'active', 'suspended', 'banned'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-[#2E1065] shadow-xs dark:bg-[#6D28D9] dark:text-white'
                    : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* User Accounts Table */}
        <div className="mt-4 overflow-hidden rounded-xl border border-[#DDD6FE] bg-white dark:border-[#34245C] dark:bg-[#1E1433]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#EDE9FE] bg-[#FAF5FF] text-[11px] font-semibold text-[#5B4B7A] dark:border-[#2F214F] dark:bg-[#19112C] dark:text-[#C4B5FD]">
                  <th className="px-4 py-3">Account & Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Role Features</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE9FE] dark:divide-[#2C1E4A]">
                {loading && users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#5B4B7A] dark:text-[#C4B5FD]">
                      Loading registered accounts...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#5B4B7A] dark:text-[#C4B5FD]">
                      No accounts match the current search or filter.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const visual = getRoleDisplayProps(u.role, u.roleName, u.roleColor);
                    const isTargetOwner = u.role === 'owner';
                    const isTargetAdmin = u.role === 'admin';
                    const isProtectedFromActor =
                      isTargetOwner || (isTargetAdmin && !isOwner);
                    const isBusy = busyUserId === u.id;

                    return (
                      <tr
                        key={u.id}
                        className="transition-colors hover:bg-[#FAF5FF]/70 dark:hover:bg-[#23193D]/60"
                      >
                        <td className="px-4 py-3 align-top">
                          <div
                            className={`text-[10px] font-extrabold uppercase tracking-wider ${visual.textClass}`}
                            style={visual.textClass ? undefined : { color: visual.hex }}
                          >
                            {visual.label}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 font-semibold text-[#1E1033] dark:text-white">
                            {visual.isOwner && (
                              <Crown
                                className="h-3.5 w-3.5 shrink-0 text-yellow-500 dark:text-yellow-400"
                                aria-label="OWNER"
                              />
                            )}
                            {visual.isAdmin && (
                              <ShieldCheck
                                className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400"
                                aria-label="ADMIN"
                              />
                            )}
                            {visual.isSpecial && (
                              <Sparkles
                                className="h-3.5 w-3.5 shrink-0 text-cyan-500 dark:text-cyan-400"
                                aria-label="SPECIAL"
                              />
                            )}
                            <span>{u.username}</span>
                          </div>

                          {/* Owner-only role assignment selector */}
                          {isOwner && !isTargetOwner && (
                            <div className="mt-1.5">
                              <select
                                value={u.role}
                                disabled={isBusy}
                                onChange={(e) => handleAssignUserRole(u, e.target.value)}
                                aria-label={`Assign role for ${u.username}`}
                                className="h-7 rounded-md border border-[#DDD6FE] bg-[#FAF5FF] px-2 text-[11px] font-semibold text-[#2E1065] outline-none focus:border-[#7C3AED] disabled:opacity-50 dark:border-[#3A2863] dark:bg-[#140D24] dark:text-[#E9D5FF]"
                              >
                                {assignableRoles.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    Role: {r.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {u.lastLoginAt && (
                            <div className="mt-1 text-[11px] text-[#6B5B8A] dark:text-[#A78BFA]">
                              Last sign-in{' '}
                              <span className="font-mono tabular-nums">
                                {new Date(u.lastLoginAt).toLocaleDateString()}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          {u.status === 'active' ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D] dark:text-[#4ADE80]">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              Active
                            </span>
                          ) : u.status === 'suspended' ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#B45309] dark:text-[#FBBF24]">
                              <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                              Suspended
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#B91C1C] dark:text-[#F87171]">
                              <Ban className="h-3.5 w-3.5 shrink-0" />
                              Banned
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top font-mono text-[11px] text-[#4C3D6E] tabular-nums dark:text-[#DDD6FE]">
                          {new Date(u.createdAt).toLocaleString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>

                        <td className="px-4 py-3 align-top">
                          {isTargetOwner ? (
                            <span className="text-[11px] font-semibold text-yellow-600 dark:text-yellow-400">
                              Full Owner Authority
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {ALL_USER_PERMISSIONS.map((perm) => {
                                const enabled = u.permissions.includes(perm.key);
                                return (
                                  <span
                                    key={perm.key}
                                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                                      enabled
                                        ? perm.isSpecial
                                          ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:border-cyan-400/40 dark:bg-cyan-400/15 dark:text-cyan-300'
                                          : 'border-[#C4B5FD] bg-[#F3E8FF] text-[#4C1D95] dark:border-[#5B3D99] dark:bg-[#2E1D50] dark:text-[#E9D5FF]'
                                        : 'border-[#E5E7EB] bg-transparent text-[#9CA3AF] line-through dark:border-[#34245C] dark:text-[#6B5B8A]'
                                    }`}
                                  >
                                    {perm.label}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top text-right">
                          {isProtectedFromActor ? (
                            <span className="text-[11px] text-[#6B5B8A] dark:text-[#A78BFA]">
                              {isTargetOwner ? 'Owner Protected' : 'Protected (Owner only)'}
                            </span>
                          ) : (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {u.status === 'active' ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleStatusChange(u, 'suspended')}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-50 whitespace-nowrap dark:border-[#78350F] dark:bg-[#2B1F0A] dark:text-[#FCD34D]"
                                >
                                  <PauseCircle className="h-3 w-3" />
                                  Suspend
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleStatusChange(u, 'active')}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-semibold text-[#166534] hover:bg-[#DCFCE7] disabled:opacity-50 whitespace-nowrap dark:border-[#14532D] dark:bg-[#0F2418] dark:text-[#86EFAC]"
                                >
                                  <UserCheck className="h-3 w-3" />
                                  {u.status === 'banned' ? 'Unban' : 'Reactivate'}
                                </button>
                              )}

                              {u.status !== 'banned' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleStatusChange(u, 'banned')}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-50 whitespace-nowrap dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#FCA5A5]"
                                >
                                  <Ban className="h-3 w-3" />
                                  Ban
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setResetTarget(u);
                                  setResetPasswordInput('');
                                  setResetError(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[#DDD6FE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4C1D95] hover:bg-[#F3E8FF] disabled:opacity-50 whitespace-nowrap dark:border-[#4C2E82] dark:bg-[#140D24] dark:text-[#DDD6FE] dark:hover:bg-[#2B1B4A]"
                              >
                                <KeyRound className="h-3 w-3" />
                                Reset Password
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setDeleteTarget(u)}
                                aria-label={`Delete ${u.username}`}
                                className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-50 whitespace-nowrap dark:text-[#F87171] dark:hover:bg-[#2A1215]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Owner-Only Edit Role Modal */}
      {isOwner && editingRole && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-role-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setEditingRole(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#DDD6FE] bg-white p-6 text-[#1E1033] shadow-2xl dark:border-[#4C2E82] dark:bg-[#1E1433] dark:text-[#F3E8FF]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="edit-role-title" className="font-display text-base font-bold">
              Edit Role: {editingRole.name}
            </h2>
            <p className="mt-1 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
              {editingRole.id === 'admin'
                ? 'ADMIN always stays red. Configure which study features ADMIN accounts can access.'
                : 'Customize role name, display color, and allowed Noventra features.'}
            </p>

            <form onSubmit={handleSaveEditedRole} className="mt-4 space-y-3.5">
              {editingRole.id !== 'admin' && (
                <>
                  <div>
                    <label
                      htmlFor="edit-role-name"
                      className="mb-1 block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]"
                    >
                      Role Name
                    </label>
                    <input
                      id="edit-role-name"
                      type="text"
                      value={editRoleName}
                      onChange={(e) => setEditRoleName(e.target.value)}
                      maxLength={24}
                      required
                      className="h-9.5 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3 text-xs outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="edit-role-color"
                      className="mb-1 block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]"
                    >
                      Role Color
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="edit-role-color"
                        type="color"
                        value={sanitizeUiHexColor(editRoleColor)}
                        onChange={(e) => setEditRoleColor(e.target.value.toUpperCase())}
                        className="h-9 w-11 cursor-pointer rounded-lg border border-[#DDD6FE] bg-white p-0.5 dark:border-[#3A2863] dark:bg-[#120B21]"
                      />
                      <input
                        type="text"
                        value={editRoleColor}
                        onChange={(e) => setEditRoleColor(e.target.value.toUpperCase())}
                        maxLength={7}
                        className="h-9 w-24 rounded-lg border border-[#DDD6FE] bg-[#FAF5FF] px-2.5 font-mono text-xs outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                      />
                      {PRESET_ROLE_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setEditRoleColor(hex)}
                          aria-label={`Select color ${hex}`}
                          className={`h-6 w-6 rounded-full border-2 ${
                            editRoleColor.toUpperCase() === hex
                              ? 'border-[#1E1033] dark:border-white'
                              : 'border-transparent'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div>
                <div className="mb-1.5 text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]">
                  Feature Permissions
                </div>
                <div className="flex flex-wrap gap-2">
                  {ALL_USER_PERMISSIONS.map((perm) => {
                    const active = editRolePermissions.includes(perm.key);
                    return (
                      <button
                        key={perm.key}
                        type="button"
                        onClick={() => toggleEditRolePerm(perm.key)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? perm.isSpecial
                              ? 'border-cyan-500 bg-cyan-600 text-white'
                              : 'border-[#7C3AED] bg-[#7C3AED] text-white'
                            : perm.isSpecial
                              ? 'border-cyan-500/30 bg-[#FAF5FF] text-cyan-700 dark:border-cyan-400/30 dark:bg-[#120B21] dark:text-cyan-300'
                              : 'border-[#DDD6FE] bg-[#FAF5FF] text-[#5B4B7A] dark:border-[#3A2863] dark:bg-[#120B21] dark:text-[#C4B5FD]'
                        }`}
                      >
                        {perm.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRole(null)}
                  className="rounded-lg border border-[#DDD6FE] px-3.5 py-2 text-xs font-medium hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:hover:bg-[#2E1D50]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyRoleId === editingRole.id}
                  className="rounded-lg bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                >
                  Save Role Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner-Only Delete Custom Role Modal */}
      {isOwner && deleteRoleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-role-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setDeleteRoleTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#DDD6FE] bg-white p-6 text-[#1E1033] shadow-2xl dark:border-[#4C2E82] dark:bg-[#1E1433] dark:text-[#F3E8FF]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="delete-role-title" className="font-display text-base font-bold">
              Delete custom role?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5B4B7A] dark:text-[#C4B5FD]">
              This deletes <strong className="text-[#1E1033] dark:text-white">{deleteRoleTarget.name}</strong> and moves any users with this role back to the default <strong className="text-[#1E1033] dark:text-white">MEMBER</strong> role.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteRoleTarget(null)}
                className="rounded-lg border border-[#DDD6FE] px-3.5 py-2 text-xs font-medium hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:hover:bg-[#2E1D50]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyRoleId === deleteRoleTarget.id}
                onClick={handleConfirmDeleteRole}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
              >
                Delete Role
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal (never shows existing password) */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pwd-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#DDD6FE] bg-white p-6 text-[#1E1033] shadow-2xl dark:border-[#4C2E82] dark:bg-[#1E1433] dark:text-[#F3E8FF]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="reset-pwd-title" className="font-display text-base font-bold">
              Reset Password for {resetTarget.username}
            </h2>
            <p className="mt-1.5 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
              Existing passwords cannot be viewed. Set a new password below and all existing sessions for this user will be signed out.
            </p>

            {resetError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#FCA5A5]"
              >
                {resetError}
              </div>
            )}

            <form onSubmit={handleConfirmResetPassword} className="mt-4 space-y-3">
              <input
                type="password"
                autoFocus
                autoComplete="new-password"
                value={resetPasswordInput}
                onChange={(e) => setResetPasswordInput(e.target.value)}
                placeholder="Enter new password (min 8 chars)"
                className="h-9.5 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3 text-xs outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg border border-[#DDD6FE] px-3.5 py-2 text-xs font-medium hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:hover:bg-[#2E1D50]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyUserId === resetTarget.id}
                  className="rounded-lg bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                >
                  Save New Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-user-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#DDD6FE] bg-white p-6 text-[#1E1033] shadow-2xl dark:border-[#4C2E82] dark:bg-[#1E1433] dark:text-[#F3E8FF]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="delete-user-title" className="font-display text-base font-bold">
              Delete user account?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5B4B7A] dark:text-[#C4B5FD]">
              This permanently removes <strong className="text-[#1E1033] dark:text-white">{deleteTarget.username}</strong> and revokes all active sessions.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#DDD6FE] px-3.5 py-2 text-xs font-medium hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:hover:bg-[#2E1D50]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyUserId === deleteTarget.id}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
