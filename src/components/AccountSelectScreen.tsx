import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Sparkles,
  Sun,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthUser, SavedProfile } from '../types/auth';
import {
  BACKEND_STATUS_MESSAGE,
  claimAdminAccount,
  loadSavedUsernames,
  loginWithPassword,
  registerAccount,
  rememberSavedUsername,
  removeSavedUsername,
  resolveSavedProfilesOnServer,
} from '../utils/authApi';
import { NoventraLogo } from './SectionLogos';

interface AccountSelectScreenProps {
  isDark: boolean;
  initialMessage?: string | null;
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

type PanelMode = 'saved' | 'create' | 'manual-login' | 'claim-admin';

export function sanitizeUiHexColor(color?: string): string {
  if (typeof color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(color.trim())) {
    return color.trim().toUpperCase();
  }
  return '#10B981';
}

export function getRoleDisplayProps(role: string, roleName?: string, roleColor?: string) {
  if (role === 'owner') {
    return {
      label: 'OWNER',
      isOwner: true,
      isAdmin: false,
      isSpecial: false,
      hex: '#EAB308',
      textClass: 'text-yellow-500 dark:text-yellow-400',
    };
  }
  if (role === 'admin') {
    return {
      label: 'ADMIN',
      isOwner: false,
      isAdmin: true,
      isSpecial: false,
      hex: '#DC2626',
      textClass: 'text-red-600 dark:text-red-400',
    };
  }
  if (role === 'special') {
    return {
      label: (roleName || 'SPECIAL').trim(),
      isOwner: false,
      isAdmin: false,
      isSpecial: true,
      hex: sanitizeUiHexColor(roleColor || '#06B6D4'),
      textClass: 'text-cyan-600 dark:text-cyan-400',
    };
  }
  return {
    label: (roleName || 'MEMBER').trim(),
    isOwner: false,
    isAdmin: false,
    isSpecial: false,
    hex: sanitizeUiHexColor(roleColor),
    textClass: '',
  };
}

export const BackendStatusMessageBox: React.FC = () => (
  <div
    role="status"
    className="flex items-start gap-3 rounded-xl border border-yellow-400/50 bg-yellow-50/90 px-4 py-3 text-xs leading-relaxed text-[#2E1065] shadow-xs dark:border-yellow-500/40 dark:bg-[#241B0D]/90 dark:text-[#FEF9C3]"
  >
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-yellow-500 dark:text-yellow-400" />
    <p>
      Noventra is currently experiencing an issue with its backend URL (VITE_API_URL). The{' '}
      <span className="rounded bg-yellow-400/25 px-1.5 py-0.5 font-extrabold uppercase tracking-wide text-yellow-700 dark:bg-yellow-400/20 dark:text-yellow-300">
        OWNER
      </span>
      ,{' '}
      <span className="rounded bg-yellow-400/25 px-1.5 py-0.5 font-extrabold uppercase tracking-wide text-yellow-700 dark:bg-yellow-400/20 dark:text-yellow-300">
        MOHAMAD
      </span>
      , is working to resolve the issue. We expect it to be fixed soon. Thank you for your
      patience!
    </p>
  </div>
);

export const RankUsernameStack: React.FC<{
  role: string;
  roleName?: string;
  roleColor?: string;
  username: string;
  align?: 'center' | 'left';
  size?: 'sm' | 'md';
}> = ({ role, roleName, roleColor, username, align = 'center', size = 'md' }) => {
  const visual = getRoleDisplayProps(role, roleName, roleColor);
  return (
    <div className={align === 'center' ? 'text-center' : 'text-left'}>
      <div
        className={`font-bold uppercase tracking-wider ${
          size === 'sm' ? 'text-[10px]' : 'text-[11px]'
        } ${visual.textClass}`}
        style={visual.textClass ? undefined : { color: visual.hex }}
      >
        {visual.label}
      </div>
      <div
        className={`mt-0.5 truncate font-semibold text-[#1E1033] dark:text-white ${
          size === 'sm' ? 'text-xs' : 'text-sm'
        }`}
      >
        {username}
      </div>
    </div>
  );
};

export const AccountSelectScreen: React.FC<AccountSelectScreenProps> = ({
  isDark,
  initialMessage = null,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [savedProfiles, setSavedProfiles] = useState<SavedProfile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [selectedUsername, setSelectedUsername] = useState<string>('');
  const [panelMode, setPanelMode] = useState<PanelMode>('saved');

  const [setupKeyInput, setSetupKeyInput] = useState('');

  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialMessage);

  useEffect(() => {
    setError(initialMessage);
  }, [initialMessage]);

  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      try {
        setProfilesLoading(true);
        const localUsernames = loadSavedUsernames();
        const resolved = await resolveSavedProfilesOnServer(localUsernames);
        if (cancelled) return;

        const nonOwnerProfiles = resolved.filter((profile) => profile.role !== 'owner');
        setSavedProfiles(nonOwnerProfiles);
        if (nonOwnerProfiles.length > 0) {
          setSelectedUsername(nonOwnerProfiles[0].username);
          setPanelMode('saved');
        } else {
          setPanelMode('manual-login');
        }
      } catch (err) {
        if (!cancelled) {
          setSavedProfiles([]);
          setPanelMode('manual-login');
          if (err instanceof Error && err.message === BACKEND_STATUS_MESSAGE) {
            setError(BACKEND_STATUS_MESSAGE);
          }
        }
      } finally {
        if (!cancelled) setProfilesLoading(false);
      }
    }

    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProfile = useMemo(
    () =>
      savedProfiles.find(
        (p) => p.username.toLowerCase() === selectedUsername.toLowerCase()
      ) || null,
    [savedProfiles, selectedUsername]
  );

  const handleSelectSaved = (profile: SavedProfile) => {
    setSelectedUsername(profile.username);
    setPanelMode('saved');
    setPasswordInput('');
    setError(null);
  };

  const handleRemoveSaved = (e: React.MouseEvent, usernameToRemove: string) => {
    e.stopPropagation();
    removeSavedUsername(usernameToRemove);
    setSavedProfiles((prev) => {
      const next = prev.filter(
        (p) => p.username.toLowerCase() !== usernameToRemove.toLowerCase()
      );
      if (selectedUsername.toLowerCase() === usernameToRemove.toLowerCase()) {
        if (next.length > 0) {
          setSelectedUsername(next[0].username);
        } else {
          setSelectedUsername('');
          setPanelMode('manual-login');
        }
      }
      return next;
    });
    setPasswordInput('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (panelMode === 'saved') {
      if (!selectedProfile) {
        setError('Please select an account first.');
        return;
      }
      if (!passwordInput) {
        setError('Please enter your password.');
        return;
      }
      try {
        setSubmitting(true);
        const user = await loginWithPassword(
          selectedProfile.username,
          passwordInput,
          rememberMe
        );
        if (user.role === 'owner') {
          removeSavedUsername(user.username);
        } else if (rememberMe) {
          rememberSavedUsername(user.username);
        }
        onAuthenticated(user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sign in failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (panelMode === 'manual-login') {
      const target = usernameInput.trim();
      if (!target) {
        setError('Please enter your username.');
        return;
      }
      if (!passwordInput) {
        setError('Please enter your password.');
        return;
      }
      try {
        setSubmitting(true);
        const user = await loginWithPassword(target, passwordInput, rememberMe);
        if (user.role === 'owner') {
          removeSavedUsername(user.username);
        } else if (rememberMe) {
          rememberSavedUsername(user.username);
        }
        onAuthenticated(user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sign in failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (panelMode === 'create') {
      const target = usernameInput.trim();
      if (!target) {
        setError('Please choose a username.');
        return;
      }
      if (passwordInput.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setError('Passwords do not match.');
        return;
      }
      try {
        setSubmitting(true);
        const user = await registerAccount(target, passwordInput, rememberMe);
        if (user.role === 'owner') {
          removeSavedUsername(user.username);
        } else if (rememberMe) {
          rememberSavedUsername(user.username);
        }
        onAuthenticated(user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create account.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (panelMode === 'claim-admin') {
      const target = usernameInput.trim();
      const key = setupKeyInput.trim();
      if (!target) {
        setError('Enter your Owner username.');
        return;
      }
      if (!key) {
        setError('Enter the Owner setup key.');
        return;
      }
      if (passwordInput.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setError('Passwords do not match.');
        return;
      }
      try {
        setSubmitting(true);
        const user = await claimAdminAccount(target, key, passwordInput, rememberMe);
        removeSavedUsername(user.username);
        onAuthenticated(user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not initialize owner account.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div className="relative flex min-h-screen w-screen flex-col items-center justify-between overflow-x-hidden overflow-y-auto bg-[#FAF5FF] px-4 py-8 text-[#1E1033] dark:bg-[#120B21] dark:text-[#F3E8FF]">
      {/* Subtle architectural ambient glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute top-1/2 left-1/2 h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-35 blur-3xl dark:opacity-30"
          style={{
            background:
              'radial-gradient(circle, rgba(139,92,246,0.42) 0%, rgba(109,40,217,0.16) 45%, transparent 72%)',
          }}
        />
      </div>

      {/* Top utility row */}
      <div className="relative z-10 flex w-full max-w-4xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <NoventraLogo className="h-8 w-8 rounded-xl" />
          <span className="font-display text-lg font-bold tracking-tight text-[#2E1065] dark:text-white">
            Noventra
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? 'Switch to Light Purple Theme' : 'Switch to Dark Purple Theme'}
          aria-label="Toggle theme"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DDD6FE] bg-white text-[#4C1D95] transition-colors hover:bg-[#F3E8FF] dark:border-[#34245C] dark:bg-[#1E1433] dark:text-[#E9D5FF] dark:hover:bg-[#2B1B4A]"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Centered Account Selection & Login Container */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 my-8 w-full max-w-2xl"
      >
        <div className="text-center">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#2E1065] sm:text-4xl dark:text-white">
            Select Your Account
          </h1>
          <p className="mt-2 text-sm text-[#5B4B7A] dark:text-[#C4B5FD]">
            Sign in with an existing account or create a new one to enter Noventra
          </p>
        </div>

        <div className="mt-7 rounded-3xl border border-[#DDD6FE] bg-white/95 p-6 shadow-[0_20px_60px_rgba(76,29,149,0.14)] backdrop-blur-xl sm:p-8 dark:border-[#3A2863] dark:bg-[#1B1230]/95 dark:shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
          {/* SECTION 1: Create New Account */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDE9FE] pb-5 dark:border-[#2E1F50]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setPanelMode(panelMode === 'create' ? (savedProfiles.length > 0 ? 'saved' : 'manual-login') : 'create');
                  setUsernameInput('');
                  setSetupKeyInput('');
                  setPasswordInput('');
                  setConfirmPasswordInput('');
                  setError(null);
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  panelMode === 'create'
                    ? 'bg-[#6D28D9] text-white shadow-sm'
                    : 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]'
                }`}
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                <span>CREATE NEW ACCOUNT</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setPanelMode('manual-login');
                setUsernameInput('');
                setPasswordInput('');
                setError(null);
              }}
              className={`text-xs font-semibold transition-colors whitespace-nowrap ${
                panelMode === 'manual-login'
                  ? 'text-[#6D28D9] underline underline-offset-4 dark:text-[#D8B4FE]'
                  : 'text-[#5B4B7A] hover:text-[#2E1065] dark:text-[#C4B5FD] dark:hover:text-white'
              }`}
            >
              Sign in with username
            </button>
          </div>

          {/* SECTION 2: Saved Accounts */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-wide text-[#5B4B7A] uppercase dark:text-[#C4B5FD]">
                SAVED ACCOUNTS
              </h2>
              {savedProfiles.length > 0 && (
                <span className="font-mono text-[11px] text-[#6B5B8A] tabular-nums dark:text-[#A78BFA]">
                  {savedProfiles.length} saved
                </span>
              )}
            </div>

            {profilesLoading ? (
              <div className="py-6 text-center text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
                Checking saved accounts...
              </div>
            ) : savedProfiles.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-[#DDD6FE] bg-[#FAF5FF] px-4 py-5 text-center text-xs text-[#5B4B7A] dark:border-[#34245C] dark:bg-[#140D24] dark:text-[#C4B5FD]">
                No saved accounts on this device yet. Create a new account or sign in below with Remember me enabled.
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-start justify-center gap-5 sm:gap-7">
                {savedProfiles.map((profile) => {
                  const isSelected =
                    panelMode === 'saved' &&
                    selectedUsername.toLowerCase() === profile.username.toLowerCase();
                  const visual = getRoleDisplayProps(
                    profile.role,
                    profile.roleName,
                    profile.roleColor
                  );
                  const initials = profile.username.slice(0, 2).toUpperCase();

                  return (
                    <div
                      key={profile.username}
                      className="group relative flex w-28 flex-col items-center sm:w-32"
                    >
                      {/* Remove Saved Account from Device button */}
                      <button
                        type="button"
                        onClick={(e) => handleRemoveSaved(e, profile.username)}
                        aria-label={`Remove ${profile.username} from this device`}
                        title="Remove from device"
                        className="absolute -top-1 right-2 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-[#DDD6FE] bg-white text-[#5B4B7A] opacity-85 shadow-xs transition-all hover:border-red-300 hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 dark:border-[#3E2A6E] dark:bg-[#23193D] dark:text-[#C4B5FD] dark:hover:border-red-700 dark:hover:bg-red-950 dark:hover:text-red-400"
                      >
                        <X className="h-3 w-3" />
                      </button>

                      {/* Circular Animated Account Selector */}
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => handleSelectSaved(profile)}
                        aria-pressed={isSelected}
                        className="relative flex h-24 w-24 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:outline-none sm:h-28 sm:w-28"
                      >
                        {/* Subtle ambient glow when selected */}
                        {isSelected && (
                          <div
                            aria-hidden="true"
                            className={`absolute inset-0 rounded-full blur-md transition-opacity ${
                              visual.isOwner
                                ? 'bg-yellow-400/35 dark:bg-yellow-400/40'
                                : visual.isAdmin
                                  ? 'bg-red-500/30 dark:bg-red-500/35'
                                  : ''
                            }`}
                            style={
                              visual.isOwner || visual.isAdmin
                                ? undefined
                                : { backgroundColor: `${visual.hex}4D` }
                            }
                          />
                        )}

                        {/* Smooth rotating orbital ring around selected circular account */}
                        {isSelected && (
                          <motion.svg
                            viewBox="0 0 120 120"
                            aria-hidden="true"
                            animate={{ rotate: 360 }}
                            transition={{ repeat: Infinity, duration: 5.5, ease: 'linear' }}
                            className={`absolute inset-0 h-full w-full ${
                              visual.isOwner
                                ? 'text-yellow-500 dark:text-yellow-400'
                                : visual.isAdmin
                                  ? 'text-red-500 dark:text-red-400'
                                  : ''
                            }`}
                            style={
                              visual.isOwner || visual.isAdmin
                                ? undefined
                                : { color: visual.hex }
                            }
                          >
                            <circle
                              cx="60"
                              cy="60"
                              r="56"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeDasharray="68 24 24 24"
                              strokeLinecap="round"
                            />
                          </motion.svg>
                        )}

                        {/* Inner circular avatar */}
                        <div
                          className={`relative flex h-20 w-20 items-center justify-center rounded-full border-2 text-xl font-bold tracking-tight transition-all sm:h-22 sm:w-22 ${
                            isSelected
                              ? visual.isOwner
                                ? 'border-yellow-500 bg-gradient-to-br from-[#2B220B] to-[#581C87] text-yellow-200 shadow-lg dark:border-yellow-400'
                                : visual.isAdmin
                                  ? 'border-red-500 bg-gradient-to-br from-[#2B1228] to-[#581C87] text-white shadow-lg dark:border-red-400'
                                  : 'bg-gradient-to-br from-[#19283A] to-[#5B21B6] text-white shadow-lg'
                              : 'border-[#DDD6FE] bg-[#F3E8FF] text-[#4C1D95] group-hover:border-[#8B5CF6] dark:border-[#3E2A6E] dark:bg-[#251942] dark:text-[#E9D5FF]'
                          }`}
                          style={
                            isSelected && !visual.isOwner && !visual.isAdmin
                              ? { borderColor: visual.hex }
                              : undefined
                          }
                        >
                          {initials}
                        </div>
                      </motion.button>

                      {/* Exact Rank & Username directly underneath circle */}
                      <div className="mt-2.5 w-full px-1">
                        <RankUsernameStack
                          role={profile.role}
                          roleName={profile.roleName}
                          roleColor={profile.roleColor}
                          username={profile.username}
                          align="center"
                        />
                        {profile.status !== 'active' && (
                          <div className="mt-0.5 text-center text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-400">
                            {profile.status}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Auth Action Form */}
          <AnimatePresence mode="wait">
            <motion.form
              key={`${panelMode}-${selectedProfile?.username || ''}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onSubmit={handleSubmit}
              className="mt-6 space-y-3.5 border-t border-[#EDE9FE] pt-5 dark:border-[#2E1F50]"
            >
              {panelMode === 'saved' && selectedProfile && (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF5FF] px-4 py-3 dark:bg-[#140D24]">
                  <RankUsernameStack
                    role={selectedProfile.role}
                    roleName={selectedProfile.roleName}
                    roleColor={selectedProfile.roleColor}
                    username={selectedProfile.username}
                    align="left"
                  />
                  <span className="text-[11px] font-medium text-[#5B4B7A] dark:text-[#C4B5FD]">
                    Enter password to continue
                  </span>
                </div>
              )}

              {panelMode === 'create' && (
                <div>
                  <div className="mb-2 text-xs font-bold text-[#2E1065] dark:text-white">
                    Create New Account
                  </div>
                  <label
                    htmlFor="select-create-username"
                    className="mb-1.5 block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7C3AED] dark:text-[#C084FC]" />
                    <input
                      id="select-create-username"
                      type="text"
                      autoFocus
                      autoComplete="username"
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="Choose a unique username (3–32 chars)"
                      className="h-10 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] pr-3 pl-9 text-sm outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                    />
                  </div>
                </div>
              )}

              {panelMode === 'manual-login' && (
                <div>
                  <div className="mb-2 text-xs font-bold text-[#2E1065] dark:text-white">
                    Sign In to Your Account
                  </div>
                  <label
                    htmlFor="select-login-username"
                    className="mb-1.5 block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7C3AED] dark:text-[#C084FC]" />
                    <input
                      id="select-login-username"
                      type="text"
                      autoFocus
                      autoComplete="username"
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="Enter your username"
                      className="h-10 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] pr-3 pl-9 text-sm outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                    />
                  </div>
                </div>
              )}

              {panelMode === 'claim-admin' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-yellow-600 dark:text-yellow-400">
                    <Crown className="h-3.5 w-3.5 shrink-0" />
                    <span>Private Owner Setup</span>
                  </div>
                  <div>
                    <label
                      htmlFor="select-owner-username"
                      className="mb-1.5 block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]"
                    >
                      Owner Username
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-yellow-600 dark:text-yellow-400" />
                      <input
                        id="select-owner-username"
                        type="text"
                        autoFocus
                        autoComplete="off"
                        value={usernameInput}
                        onChange={(e) => setUsernameInput(e.target.value)}
                        placeholder="Enter owner username manually"
                        className="h-10 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] pr-3 pl-9 text-sm outline-none focus:border-yellow-500 dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="select-owner-setup-key"
                      className="mb-1.5 block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]"
                    >
                      Owner Setup Key
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-yellow-600 dark:text-yellow-400" />
                      <input
                        id="select-owner-setup-key"
                        type="password"
                        autoComplete="off"
                        value={setupKeyInput}
                        onChange={(e) => setSetupKeyInput(e.target.value)}
                        placeholder="Enter server OWNER_SETUP_KEY"
                        className="h-10 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] pr-3 pl-9 text-sm outline-none focus:border-yellow-500 dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {error &&
                (error === BACKEND_STATUS_MESSAGE ? (
                  <BackendStatusMessageBox />
                ) : (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#2A1215] dark:text-[#FCA5A5]"
                  >
                    {error}
                  </div>
                ))}

              <div>
                <label
                  htmlFor="select-account-password"
                  className="mb-1.5 block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7C3AED] dark:text-[#C084FC]" />
                  <input
                    id="select-account-password"
                    type={showPassword ? 'text' : 'password'}
                    autoFocus={panelMode === 'saved'}
                    autoComplete={
                      panelMode === 'create' || panelMode === 'claim-admin'
                        ? 'new-password'
                        : 'current-password'
                    }
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder={
                      panelMode === 'create' || panelMode === 'claim-admin'
                        ? 'Minimum 8 characters'
                        : 'Enter password'
                    }
                    className="h-10 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] pr-10 pl-9 text-sm outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B5B8A] hover:bg-[#EDE9FE] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {(panelMode === 'create' || panelMode === 'claim-admin') && (
                <div>
                  <label
                    htmlFor="select-account-confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7C3AED] dark:text-[#C084FC]" />
                    <input
                      id="select-account-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="Re-enter password"
                      className="h-10 w-full rounded-xl border border-[#DDD6FE] bg-[#FAF5FF] pr-3 pl-9 text-sm outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#4C3D6E] select-none dark:text-[#DDD6FE]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-[#C4B5FD] text-[#7C3AED] focus:ring-[#7C3AED]"
                  />
                  <span>
                    {panelMode === 'claim-admin'
                      ? 'Keep me signed in on this browser'
                      : 'Remember me & save account on this device'}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#6D28D9] disabled:opacity-50"
                >
                  <span>
                    {submitting
                      ? 'Authenticating...'
                      : panelMode === 'create'
                        ? 'Create Account & Enter'
                        : panelMode === 'claim-admin'
                          ? 'Activate Owner & Enter'
                          : 'Enter Noventra'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.form>
          </AnimatePresence>
        </div>
      </motion.div>

      <div className="relative z-10 flex items-center gap-3 text-xs text-[#6B5B8A] dark:text-[#A78BFA]">
        <span>Made by Mohamad(XR7X)</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => {
            setPanelMode('claim-admin');
            setUsernameInput('');
            setSetupKeyInput('');
            setPasswordInput('');
            setConfirmPasswordInput('');
            setError(null);
          }}
          className="text-[#6B5B8A] underline-offset-4 hover:text-[#4C1D95] hover:underline dark:text-[#A78BFA] dark:hover:text-[#E9D5FF]"
        >
          Owner Setup
        </button>
      </div>
    </div>
  );
};
