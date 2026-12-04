import React, { useState } from 'react';
import { CheckCircle2, Crown, KeyRound, ShieldCheck, Sparkles, User, X } from 'lucide-react';
import { ALL_USER_PERMISSIONS, AuthUser } from '../types/auth';
import { changeOwnPassword } from '../utils/authApi';
import { getRoleDisplayProps } from './AccountSelectScreen';

interface AccountModalProps {
  user: AuthUser;
  onClose: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({ user, onClose }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const visual = getRoleDisplayProps(user.role, user.roleName, user.roleColor);
  const standardPerms = ALL_USER_PERMISSIONS.filter((p) => !p.isSpecial);
  const specialPerms = ALL_USER_PERMISSIONS.filter((p) => p.isSpecial);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    try {
      setSaving(true);
      await changeOwnPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Password updated cleanly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl border border-[#DDD6FE] bg-white p-6 text-[#1E1033] shadow-2xl dark:border-[#4C2E82] dark:bg-[#1B1230] dark:text-[#F3E8FF]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account settings"
          className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full text-[#5B4B7A] transition-colors hover:bg-[#F3E8FF] hover:text-[#2E1065] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50] dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-xl ${
              visual.isOwner
                ? 'bg-yellow-400/20 text-yellow-600 dark:bg-yellow-400/15 dark:text-yellow-400'
                : visual.isAdmin
                  ? 'bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400'
                  : visual.isSpecial
                    ? 'bg-cyan-500/15 text-cyan-600 dark:bg-cyan-400/15 dark:text-cyan-400'
                    : 'bg-[#EDE9FE] dark:bg-[#2E1D50]'
            }`}
            style={
              visual.isOwner || visual.isAdmin || visual.isSpecial
                ? undefined
                : { color: visual.hex }
            }
          >
            {visual.isOwner ? (
              <Crown className="h-5 w-5" />
            ) : visual.isAdmin ? (
              <ShieldCheck className="h-5 w-5" />
            ) : visual.isSpecial ? (
              <Sparkles className="h-5 w-5" />
            ) : (
              <User className="h-5 w-5" />
            )}
          </div>
          <div>
            <div
              className={`text-[11px] font-bold uppercase tracking-wider ${visual.textClass}`}
              style={visual.textClass ? undefined : { color: visual.hex }}
            >
              {visual.label}
            </div>
            <h2 id="account-modal-title" className="font-display text-lg font-bold tracking-tight">
              {user.username}
            </h2>
            <p className="text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
              Status: {user.status === 'active' ? 'Active' : user.status} · Joined{' '}
              <span className="font-mono tabular-nums">
                {new Date(user.createdAt).toLocaleDateString()}
              </span>
            </p>
          </div>
        </div>

        {/* Permissions overview (read-only for account owner) */}
        <div className="mt-5 space-y-3 border-t border-[#EDE9FE] pt-4 dark:border-[#2F214F]">
          <div>
            <div className="text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]">
              Account Access Permissions
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
              {standardPerms.map((perm) => {
                const granted = visual.isOwner || user.permissions.includes(perm.key);
                return (
                  <span
                    key={perm.key}
                    className={
                      granted
                        ? 'font-medium text-[#1E1033] dark:text-white'
                        : 'line-through opacity-45'
                    }
                  >
                    {perm.label}
                  </span>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>SPECIAL Perks</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {specialPerms.map((perm) => {
                const granted = visual.isOwner || user.permissions.includes(perm.key);
                return (
                  <span
                    key={perm.key}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                      granted
                        ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:border-cyan-400/40 dark:bg-cyan-400/15 dark:text-cyan-300'
                        : 'border-[#E5E7EB] text-[#9CA3AF] line-through opacity-60 dark:border-[#34245C] dark:text-[#6B5B8A]'
                    }`}
                  >
                    {perm.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Change own password */}
        <form
          onSubmit={handlePasswordSubmit}
          className="mt-5 space-y-3 border-t border-[#EDE9FE] pt-4 dark:border-[#2F214F]"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]">
            <KeyRound className="h-3.5 w-3.5" />
            <span>Change Your Password</span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-3 py-2 text-xs font-medium text-[#166534] dark:border-[#14532D] dark:bg-[#0F2418] dark:text-[#86EFAC]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <input
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="h-9.5 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3 text-xs outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
          />
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 8 characters)"
            className="h-9.5 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3 text-xs outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
          />
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="h-9.5 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] px-3 text-xs outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
          />

          <button
            type="submit"
            disabled={saving}
            className="flex h-9.5 w-full items-center justify-center rounded-xl bg-[#7C3AED] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9] disabled:opacity-50"
          >
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
};
