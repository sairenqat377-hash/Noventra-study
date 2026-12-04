import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  Lock,
  Star,
  Plus,
  X,
  Sun,
  Moon,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Globe,
  User,
  Sparkles,
  ShieldCheck,
  ShieldOff,
  Puzzle,
  ArrowUpRight,
  LogOut,
  KeyRound,
  ShieldAlert,
  Crown,
  Palette,
  Dices,
  BookmarkCheck,
  Clapperboard,
  EyeOff,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BrowserTab,
  GameEntry,
  NavSection,
  SearchEngine,
  UnblockerMode,
  UnblockerSettings,
} from './types/game';
import { AuthUser, UserPermission } from './types/auth';
import { GameArtwork } from './components/GameArtwork';
import { NewTabPage } from './components/NewTabPage';
import { GameViewport } from './components/GameViewport';
import { SearchResultsPage } from './components/SearchResultsPage';
import { WebViewport } from './components/WebViewport';
import { AddGameModal } from './components/AddGameModal';
import { NoventraLogo, SearchEngineLogo, SectionLogo } from './components/SectionLogos';
import { LoadingScreen } from './components/LoadingScreen';
import {
  AccountSelectScreen,
  RankUsernameStack,
  getRoleDisplayProps,
} from './components/AccountSelectScreen';
import { AccountModal } from './components/AccountModal';
import { AdminDashboard } from './components/AdminDashboard';
import { StaffConsole } from './components/StaffConsole';
import { CosmicTheme } from './components/LivelyBackground';
import {
  authFetch,
  fetchCurrentUser,
  getApiBaseUrl,
  logoutSession,
  refreshProxyTicket,
  registerSessionExpiredHandler,
  rememberSavedUsername,
  removeSavedUsername,
  saveUserLastRoute,
} from './utils/authApi';
import {
  loadUnblockerSettings,
  saveUnblockerSettings,
} from './utils/unblocker';

const STORAGE_BOOKMARKS = 'noventra_bookmarks_v1';
const STORAGE_RECENTS = 'noventra_recents_v1';
const STORAGE_CUSTOM_GAMES = 'noventra_custom_items_v1';
const STORAGE_DELETED_ITEMS = 'noventra_deleted_items_v1';
const STORAGE_THEME = 'noventra_theme_v1';
const STORAGE_ENGINE = 'noventra_search_engine_v1';
const STORAGE_COSMIC_THEME = 'noventra_cosmic_theme_v1';
const STORAGE_CLOAK_PRESET = 'noventra_cloak_preset_v1';
const STORAGE_SAVED_WORKSPACE = 'noventra_workspace_tabs_v1';

type CloakPreset = 'none' | 'docs' | 'classroom' | 'wikipedia';
const CLOAK_TITLES: Record<CloakPreset, string> = {
  none: '',
  docs: 'Google Docs',
  classroom: 'Home - Classroom',
  wikipedia: 'Wikipedia, the free encyclopedia',
};

const NEWTAB_URL = 'noventra://newtab';
const SIDEBAR_SECTIONS: Array<Exclude<NavSection, 'Home'>> = [
  'Games',
  'Apps',
  'Movies',
  'AI',
  'Anime',
];

function createTab(initialUrl = NEWTAB_URL): BrowserTab {
  return {
    tabId: 'tab-' + Math.random().toString(36).slice(2, 9),
    history: [initialUrl],
    historyIndex: 0,
    reloadKey: 0,
  };
}

function parseTabRoute(url: string):
  | { type: 'newtab'; section: NavSection }
  | { type: 'item'; id: string }
  | { type: 'search'; query: string; engine: SearchEngine }
  | { type: 'web'; webUrl: string }
  | { type: 'admin' }
  | { type: 'staff' } {
  if (url === 'noventra://admin') {
    return { type: 'admin' };
  }
  if (url === 'noventra://staff') {
    return { type: 'staff' };
  }

  if (url.startsWith('noventra://web?')) {
    const params = new URLSearchParams(url.slice('noventra://web?'.length));
    const webUrl = params.get('url') || '';
    if (webUrl) return { type: 'web', webUrl };
  }

  if (url.startsWith('noventra://search?')) {
    const params = new URLSearchParams(url.slice('noventra://search?'.length));
    const q = params.get('q') || '';
    const engine: SearchEngine = params.get('engine') === 'duckduckgo' ? 'duckduckgo' : 'google';
    return { type: 'search', query: q, engine };
  }

  if (url.startsWith('noventra://item/')) {
    return { type: 'item', id: url.slice('noventra://item/'.length) };
  }

  if (url.startsWith('noventra://section/')) {
    const sec = url.slice('noventra://section/'.length) as NavSection;
    if (sec === 'Games' || sec === 'Apps' || sec === 'Movies' || sec === 'AI') {
      return { type: 'newtab', section: sec };
    }
  }

  return { type: 'newtab', section: 'Home' };
}

function looksLikeWebUrl(input: string): string | null {
  if (/^https?:\/\//i.test(input)) return input;
  if (!input.includes(' ') && /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(input)) {
    return `https://${input}`;
  }
  return null;
}

const INITIAL_APP_BASE_URL =
  typeof window !== 'undefined'
    ? new URL(import.meta.env.BASE_URL || './', window.location.href).href
    : './';

function resolveAppUrl(rawUrl: string): string {
  if (!rawUrl || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) return rawUrl;
  const cleanPath = rawUrl.slice(1);
  if (typeof window !== 'undefined') {
    return new URL(cleanPath, INITIAL_APP_BASE_URL).toString();
  }
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${cleanPath}`;
}

export default function App() {
  const [builtInItems, setBuiltInItems] = useState<GameEntry[]>([]);
  const [customItems, setCustomItems] = useState<GameEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CUSTOM_GAMES);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [deletedIds, setDeletedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_DELETED_ITEMS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [splashVisible, setSplashVisible] = useState(false);
  const [splashProgress, setSplashProgress] = useState(18);
  const [splashStatus, setSplashStatus] = useState('Loading games & apps...');
  const [minSplashDone, setMinSplashDone] = useState(false);
  const splashTimerRef = useRef<number | null>(null);

  const [tabs, setTabs] = useState<BrowserTab[]>(() => [createTab(NEWTAB_URL)]);
  const [activeTabId, setActiveTabId] = useState<string>('');
  const [omniboxValue, setOmniboxValue] = useState(NEWTAB_URL);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [searchEngine, setSearchEngine] = useState<SearchEngine>(() => {
    try {
      return localStorage.getItem(STORAGE_ENGINE) === 'duckduckgo' ? 'duckduckgo' : 'google';
    } catch {
      return 'google';
    }
  });

  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_BOOKMARKS);
      return saved ? JSON.parse(saved) : ['cookie-clicker', 'cinema-vault', 'anime-tracker'];
    } catch {
      return ['cookie-clicker', 'cinema-vault', 'anime-tracker'];
    }
  });

  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_RECENTS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<GameEntry | null>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const creatorMenuRef = useRef<HTMLDivElement>(null);

  const [unblockerSettings, setUnblockerSettings] = useState<UnblockerSettings>(() =>
    loadUnblockerSettings()
  );
  const [backendAvailable, setBackendAvailable] = useState(false);
  const [extensionOpen, setExtensionOpen] = useState(false);
  const [extensionUrlInput, setExtensionUrlInput] = useState('');
  const extensionMenuRef = useRef<HTMLDivElement>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const viewportContainerRef = useRef<HTMLDivElement>(null);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authScreenMessage, setAuthScreenMessage] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const hasRestoredRouteRef = useRef(false);

  const [proxyTicket, setProxyTicket] = useState<string | null>(null);
  const [perksMenuOpen, setPerksMenuOpen] = useState(false);
  const perksMenuRef = useRef<HTMLDivElement>(null);
  const [cosmicTheme, setCosmicTheme] = useState<CosmicTheme>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_COSMIC_THEME);
      if (
        saved === 'violet' ||
        saved === 'cyan' ||
        saved === 'crimson' ||
        saved === 'emerald' ||
        saved === 'gold'
      ) {
        return saved;
      }
      return 'violet';
    } catch {
      return 'violet';
    }
  });
  const [cloakPreset, setCloakPreset] = useState<CloakPreset>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CLOAK_PRESET);
      if (saved === 'docs' || saved === 'classroom' || saved === 'wikipedia') {
        return saved;
      }
      return 'none';
    } catch {
      return 'none';
    }
  });
  const [cinemaDimmer, setCinemaDimmer] = useState(false);
  const [savedWorkspaceCount, setSavedWorkspaceCount] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_WORKSPACE);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  });

  const triggerEntrySplash = (statusText = 'Preparing your Noventra workspace...') => {
    if (splashTimerRef.current !== null) {
      window.clearTimeout(splashTimerRef.current);
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    setMinSplashDone(false);
    setSplashProgress((prev) => (prev < 45 ? 45 : prev));
    setSplashStatus(statusText);
    setSplashVisible(true);

    splashTimerRef.current = window.setTimeout(
      () => {
        setMinSplashDone(true);
      },
      prefersReducedMotion ? 150 : 1200
    );
  };

  useEffect(() => {
    return () => {
      if (splashTimerRef.current !== null) {
        window.clearTimeout(splashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    saveUnblockerSettings(unblockerSettings);
  }, [unblockerSettings]);

  useEffect(() => {
    registerSessionExpiredHandler((msg) => {
      handleSessionExpired(msg);
    });
    return () => {
      registerSessionExpiredHandler(null);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchCurrentUser()
      .then(({ user, error: sessionErr }) => {
        if (cancelled) return;
        if (user) {
          if (user.role === 'owner') {
            removeSavedUsername(user.username);
          } else {
            rememberSavedUsername(user.username);
          }
          const restoredUrl = user.lastRoute || NEWTAB_URL;
          const restoredTab = createTab(restoredUrl);
          setTabs([restoredTab]);
          setActiveTabId(restoredTab.tabId);
          hasRestoredRouteRef.current = true;
          setAuthUser(user);
          triggerEntrySplash(`Restoring session for ${user.username}...`);
        } else {
          setAuthUser(null);
          if (sessionErr) {
            setAuthScreenMessage(sessionErr);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Periodic & focus-triggered server session re-validation while authenticated
  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;

    const verifySessionStillValid = async () => {
      try {
        const { user, error: sessionErr } = await fetchCurrentUser();
        if (cancelled) return;
        if (!user) {
          handleSessionExpired(sessionErr || 'Your session expired. Please sign in again.');
        } else {
          setAuthUser(user);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        verifySessionStillValid();
      }
    };

    window.addEventListener('focus', verifySessionStillValid);
    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(verifySessionStillValid, 45000);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', verifySessionStillValid);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [authUser?.id]);

  useEffect(() => {
    if (!authUser) {
      setBackendAvailable(false);
      setProxyTicket(null);
      return;
    }
    let cancelled = false;
    authFetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && data.ok) {
          setBackendAvailable(true);
        }
      })
      .catch(() => {
        if (!cancelled) setBackendAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authUser?.id]);

  // Keep scoped iframe proxy ticket fresh for cookie-restricted school Chromebooks
  useEffect(() => {
    if (
      !authUser ||
      (authUser.role !== 'owner' && !authUser.permissions.includes('unblocker'))
    ) {
      setProxyTicket(null);
      return;
    }
    let cancelled = false;
    const syncTicket = async () => {
      const t = await refreshProxyTicket();
      if (!cancelled) setProxyTicket(t);
    };
    syncTicket();
    const timer = window.setInterval(syncTicket, 45 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authUser?.id, authUser?.role, authUser?.permissions.join(',')]);

  useEffect(() => {
    if (!creatorOpen && !extensionOpen && !accountMenuOpen && !perksMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        creatorOpen &&
        creatorMenuRef.current &&
        !creatorMenuRef.current.contains(e.target as Node)
      ) {
        setCreatorOpen(false);
      }
      if (
        extensionOpen &&
        extensionMenuRef.current &&
        !extensionMenuRef.current.contains(e.target as Node)
      ) {
        setExtensionOpen(false);
      }
      if (
        accountMenuOpen &&
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
      if (
        perksMenuOpen &&
        perksMenuRef.current &&
        !perksMenuRef.current.contains(e.target as Node)
      ) {
        setPerksMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreatorOpen(false);
        setExtensionOpen(false);
        setAccountMenuOpen(false);
        setPerksMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [creatorOpen, extensionOpen, accountMenuOpen, perksMenuOpen]);

  useEffect(() => {
    if (!activeTabId && tabs.length > 0) {
      setActiveTabId(tabs[0].tabId);
    }
  }, [activeTabId, tabs]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem(STORAGE_THEME, isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    localStorage.setItem(STORAGE_ENGINE, searchEngine);
  }, [searchEngine]);

  useEffect(() => {
    localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify(bookmarkedIds));
  }, [bookmarkedIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_RECENTS, JSON.stringify(recentIds));
  }, [recentIds]);

  useEffect(() => {
    localStorage.setItem(STORAGE_CUSTOM_GAMES, JSON.stringify(customItems));
  }, [customItems]);

  useEffect(() => {
    localStorage.setItem(STORAGE_DELETED_ITEMS, JSON.stringify(deletedIds));
  }, [deletedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COSMIC_THEME, cosmicTheme);
    } catch {
      // Ignore storage errors
    }
  }, [cosmicTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CLOAK_PRESET, cloakPreset);
    } catch {
      // Ignore storage errors
    }
  }, [cloakPreset]);

  useEffect(() => {
    if (splashVisible && !loading && minSplashDone) {
      setSplashProgress(100);
      setSplashStatus('Ready');
      const exitTimer = window.setTimeout(() => {
        setSplashVisible(false);
      }, 280);
      return () => window.clearTimeout(exitTimer);
    }
  }, [splashVisible, loading, minSplashDone]);

  useEffect(() => {
    if (!authUser) {
      setBuiltInItems([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function loadAllCatalogs() {
      try {
        setLoading(true);
        setSplashProgress(24);
        setSplashStatus('Loading games catalog...');

        let loadedGames: GameEntry[] = [];
        const canAccessGames =
          authUser!.role === 'owner' || authUser!.permissions.includes('games');
        if (canAccessGames) {
          const gameCatalogRes = await fetch(resolveAppUrl('/games/catalog.json'));
          if (!gameCatalogRes.ok) throw new Error('Failed to load game catalog');
          const gameCatalog: { games: string[] } = await gameCatalogRes.json();

          if (!cancelled) {
            setSplashProgress(48);
            setSplashStatus('Loading games & artwork...');
          }

          const gameOutcomes = await Promise.allSettled(
            (gameCatalog.games || []).map(async (jsonPath): Promise<GameEntry> => {
              const r = await fetch(resolveAppUrl(jsonPath));
              if (!r.ok) throw new Error(`Failed to load ${jsonPath}`);
              const data: GameEntry = await r.json();
              return {
                ...data,
                iframeUrl: resolveAppUrl(data.iframeUrl),
                thumbnailUrl: data.thumbnailUrl ? resolveAppUrl(data.thumbnailUrl) : undefined,
                section: 'Games',
                jsonPath,
              };
            })
          );

          loadedGames = gameOutcomes
            .filter(
              (result): result is PromiseFulfilledResult<GameEntry> =>
                result.status === 'fulfilled'
            )
            .map((result) => result.value);

          if ((gameCatalog.games || []).length > 0 && loadedGames.length === 0) {
            throw new Error('Failed to load game catalog');
          }
        }

        if (!cancelled) {
          setSplashProgress(76);
          setSplashStatus('Preparing apps & Unblocker extension...');
        }

        const sectionFiles = [
          '/catalogs/movies.json',
          '/catalogs/apps.json',
          '/catalogs/anime.json',
          '/catalogs/ai.json',
        ];
        const sectionResults = await Promise.all(
          sectionFiles.map(async (path) => {
            try {
              const r = await fetch(resolveAppUrl(path));
              if (!r.ok) return [];
              const data: { items?: GameEntry[] } = await r.json();
              return (data.items || []).map((item) => {
                let resolvedIframe = resolveAppUrl(item.iframeUrl);
                const apiBase = getApiBaseUrl();
                if (item.id === 'youtube' && apiBase && resolvedIframe.includes('/apps/youtube/')) {
                  const sep = resolvedIframe.includes('?') ? '&' : '?';
                  resolvedIframe = `${resolvedIframe}${sep}apiBase=${encodeURIComponent(apiBase)}`;
                }
                return {
                  ...item,
                  iframeUrl: resolvedIframe,
                  thumbnailUrl: item.thumbnailUrl ? resolveAppUrl(item.thumbnailUrl) : undefined,
                  jsonPath: path,
                };
              });
            } catch {
              return [];
            }
          })
        );

        if (!cancelled) {
          setBuiltInItems([...loadedGames, ...sectionResults.flat()]);
          setSplashProgress(94);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load Noventra catalogs');
          setSplashProgress(100);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadAllCatalogs();
    return () => {
      cancelled = true;
    };
  }, [authUser?.id, authUser?.role, authUser?.permissions.join(',')]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const allItems = useMemo(
    () =>
      [...builtInItems, ...customItems].filter((item) => !deletedIds.includes(item.id)),
    [builtInItems, customItems, deletedIds]
  );

  const activeTab = useMemo(
    () => tabs.find((t) => t.tabId === activeTabId) || tabs[0],
    [tabs, activeTabId]
  );

  const currentUrl = activeTab ? activeTab.history[activeTab.historyIndex] : NEWTAB_URL;
  const parsedRoute = useMemo(() => parseTabRoute(currentUrl), [currentUrl]);

  const activeItem = useMemo(() => {
    if (parsedRoute.type !== 'item') return null;
    return allItems.find((g) => g.id === parsedRoute.id) || null;
  }, [parsedRoute, allItems]);

  const isOwnerUser = authUser?.role === 'owner';
  const isStaffUser = authUser?.role === 'admin';

  const hasPermission = (perm: UserPermission): boolean => {
    if (!authUser) return false;
    if (authUser.role === 'owner') return true;
    return authUser.permissions.includes(perm);
  };

  const hasThemesPerk = hasPermission('special_themes');
  const hasVipFlairPerk = hasPermission('special_fx');
  const hasShortcutsPerk = hasPermission('special_shortcuts');
  const hasTheaterPerk = hasPermission('special_theater');
  const hasGatewayPerk = hasPermission('special_gateway');
  const hasAnySpecialToolbarPerk = hasThemesPerk || hasTheaterPerk || hasGatewayPerk;
  const effectiveCosmicTheme: CosmicTheme = hasThemesPerk ? cosmicTheme : 'violet';
  const effectiveCloakPreset: CloakPreset = hasTheaterPerk ? cloakPreset : 'none';
  const effectiveCinemaDimmer = hasTheaterPerk && cinemaDimmer;

  useEffect(() => {
    setOmniboxValue(parsedRoute.type === 'web' ? parsedRoute.webUrl : currentUrl);
    if (effectiveCloakPreset !== 'none') {
      document.title = CLOAK_TITLES[effectiveCloakPreset];
      return;
    }
    if (activeItem) {
      document.title = `${activeItem.title} - Noventra`;
    } else if (parsedRoute.type === 'admin') {
      document.title = 'Owner Console - Noventra';
    } else if (parsedRoute.type === 'staff') {
      document.title = 'Admin Hub - Noventra';
    } else if (parsedRoute.type === 'web') {
      document.title = `${parsedRoute.webUrl} - Noventra`;
    } else if (parsedRoute.type === 'search') {
      document.title = `${parsedRoute.query} - Noventra Search`;
    } else if (parsedRoute.type === 'newtab' && parsedRoute.section !== 'Home') {
      document.title = `${parsedRoute.section} - Noventra`;
    } else {
      document.title = 'New Tab - Noventra';
    }
  }, [currentUrl, activeItem, parsedRoute, effectiveCloakPreset]);

  useEffect(() => {
    if (!authUser || !hasRestoredRouteRef.current) return;
    const timer = window.setTimeout(() => {
      saveUserLastRoute(currentUrl);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [authUser, currentUrl]);

  const openRoleConsole = () => {
    setAccountMenuOpen(false);
    if (!activeTab) return;
    if (isOwnerUser) {
      navigateTab(activeTab.tabId, 'noventra://admin');
    } else if (isStaffUser) {
      navigateTab(activeTab.tabId, 'noventra://staff');
    }
  };

  const handleSaveWorkspaceTabs = () => {
    const urls = tabs
      .map((t) => t.history[t.historyIndex])
      .filter((u) => typeof u === 'string' && u.startsWith('noventra://'))
      .slice(0, 12);
    try {
      localStorage.setItem(STORAGE_SAVED_WORKSPACE, JSON.stringify(urls));
      setSavedWorkspaceCount(urls.length);
    } catch {
      // Ignore storage issues
    }
  };

  const handleRestoreWorkspaceTabs = () => {
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_WORKSPACE);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed) || parsed.length === 0) return;
      const validUrls = parsed.filter(
        (u): u is string => typeof u === 'string' && u.startsWith('noventra://')
      );
      if (validUrls.length === 0) return;
      const restored = validUrls.map((u) => createTab(u));
      setTabs(restored);
      setActiveTabId(restored[0].tabId);
      setPerksMenuOpen(false);
    } catch {
      // Ignore malformed stored tabs
    }
  };

  const handleSpinRandomGame = () => {
    const gamesOnly = allItems.filter((i) => (i.section || 'Games') === 'Games');
    if (gamesOnly.length > 0) {
      const pick = gamesOnly[Math.floor(Math.random() * gamesOnly.length)];
      openItem(pick, false);
    } else {
      selectSection('Games');
    }
    setPerksMenuOpen(false);
  };

  const refreshAuthenticatedUser = async () => {
    try {
      const { user } = await fetchCurrentUser();
      if (user) {
        setAuthUser(user);
      }
    } catch {
      // Ignore background refresh error
    }
  };

  const handleAccountAuthenticated = (user: AuthUser) => {
    if (user.role === 'owner') {
      removeSavedUsername(user.username);
    } else {
      rememberSavedUsername(user.username);
    }
    const restoredUrl = user.lastRoute || NEWTAB_URL;
    const freshTab = createTab(restoredUrl);
    setTabs([freshTab]);
    setActiveTabId(freshTab.tabId);
    hasRestoredRouteRef.current = true;
    setAuthScreenMessage(null);
    setAuthUser(user);
    triggerEntrySplash(`Welcome back, ${user.username}...`);
  };

  const handleSignOut = async () => {
    setAccountMenuOpen(false);
    setAccountModalOpen(false);
    setExtensionOpen(false);
    setPerksMenuOpen(false);
    setCreatorOpen(false);
    setAddModalOpen(false);
    setPendingDeleteItem(null);
    await logoutSession();
    hasRestoredRouteRef.current = false;
    setSplashVisible(false);
    setBuiltInItems([]);
    setBackendAvailable(false);
    setProxyTicket(null);
    setError(null);
    setAuthUser(null);
    setAuthScreenMessage(null);
    const fresh = createTab(NEWTAB_URL);
    setTabs([fresh]);
    setActiveTabId(fresh.tabId);
  };

  const handleSessionExpired = (msg?: string) => {
    setAccountMenuOpen(false);
    setAccountModalOpen(false);
    setExtensionOpen(false);
    setPerksMenuOpen(false);
    setCreatorOpen(false);
    setAddModalOpen(false);
    setPendingDeleteItem(null);
    hasRestoredRouteRef.current = false;
    setSplashVisible(false);
    setBuiltInItems([]);
    setBackendAvailable(false);
    setProxyTicket(null);
    setError(null);
    setAuthUser(null);
    setAuthScreenMessage(msg || 'Your session expired. Please sign in again.');
    const fresh = createTab(NEWTAB_URL);
    setTabs([fresh]);
    setActiveTabId(fresh.tabId);
  };

  const recordRecent = (itemId: string) => {
    setRecentIds((prev) => [itemId, ...prev.filter((id) => id !== itemId)].slice(0, 8));
  };

  const navigateTab = (tabId: string, url: string) => {
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.tabId !== tabId) return tab;
        const nextHistory = [...tab.history.slice(0, tab.historyIndex + 1), url];
        return {
          ...tab,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
        };
      })
    );
  };

  const openItem = (item: GameEntry, openInNewTab = false) => {
    const targetUrl = `noventra://item/${item.id}`;
    recordRecent(item.id);
    if (openInNewTab) {
      const fresh = createTab(targetUrl);
      setTabs((prev) => [...prev, fresh]);
      setActiveTabId(fresh.tabId);
    } else if (activeTab) {
      navigateTab(activeTab.tabId, targetUrl);
    }
  };

  const openWebUrl = (webUrl: string, openInNewTab = false) => {
    const targetUrl = `noventra://web?url=${encodeURIComponent(webUrl)}`;
    if (openInNewTab) {
      const fresh = createTab(targetUrl);
      setTabs((prev) => [...prev, fresh]);
      setActiveTabId(fresh.tabId);
    } else if (activeTab) {
      navigateTab(activeTab.tabId, targetUrl);
    }
  };

  const selectSection = (section: NavSection) => {
    if (!activeTab) return;
    const url = section === 'Home' ? NEWTAB_URL : `noventra://section/${section}`;
    navigateTab(activeTab.tabId, url);
  };

  const submitWebSearch = (query: string, engine: SearchEngine) => {
    if (!activeTab) return;
    const url = `noventra://search?engine=${encodeURIComponent(engine)}&q=${encodeURIComponent(query)}`;
    navigateTab(activeTab.tabId, url);
  };

  const handleNewTab = () => {
    const fresh = createTab(NEWTAB_URL);
    setTabs((prev) => [...prev, fresh]);
    setActiveTabId(fresh.tabId);
  };

  const handleCloseTab = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    setTabs((prev) => {
      if (prev.length === 1) {
        const fresh = createTab(NEWTAB_URL);
        setActiveTabId(fresh.tabId);
        return [fresh];
      }
      const idx = prev.findIndex((t) => t.tabId === tabId);
      const next = prev.filter((t) => t.tabId !== tabId);
      if (activeTabId === tabId) {
        const fallback = next[Math.min(idx, next.length - 1)];
        setActiveTabId(fallback.tabId);
      }
      return next;
    });
  };

  const handleBack = () => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    setTabs((prev) =>
      prev.map((t) =>
        t.tabId === activeTab.tabId ? { ...t, historyIndex: t.historyIndex - 1 } : t
      )
    );
  };

  const handleForward = () => {
    if (!activeTab || activeTab.historyIndex >= activeTab.history.length - 1) return;
    setTabs((prev) =>
      prev.map((t) =>
        t.tabId === activeTab.tabId ? { ...t, historyIndex: t.historyIndex + 1 } : t
      )
    );
  };

  const handleReload = () => {
    if (!activeTab) return;
    setTabs((prev) =>
      prev.map((t) => (t.tabId === activeTab.tabId ? { ...t, reloadKey: t.reloadKey + 1 } : t))
    );
  };

  const handleHome = () => {
    if (!activeTab) return;
    if (currentUrl !== NEWTAB_URL) {
      navigateTab(activeTab.tabId, NEWTAB_URL);
    }
  };

  const handleOmniboxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    const raw = omniboxValue.trim();
    if (!raw || raw.toLowerCase() === NEWTAB_URL || raw.toLowerCase() === 'home') {
      navigateTab(activeTab.tabId, NEWTAB_URL);
      return;
    }

    if (raw.startsWith('noventra://')) {
      if (raw.toLowerCase() === 'noventra://admin' && !isOwnerUser) {
        navigateTab(activeTab.tabId, isStaffUser ? 'noventra://staff' : NEWTAB_URL);
        return;
      }
      if (raw.toLowerCase() === 'noventra://staff' && !isOwnerUser && !isStaffUser) {
        navigateTab(activeTab.tabId, NEWTAB_URL);
        return;
      }
      navigateTab(activeTab.tabId, raw);
      return;
    }

    const secMatch = (['Games', 'Apps', 'Movies', 'AI'] as const).find(
      (s) => s.toLowerCase() === raw.toLowerCase()
    );
    if (secMatch) {
      selectSection(secMatch);
      return;
    }

    const exactItem = allItems.find(
      (g) => g.id.toLowerCase() === raw.toLowerCase() || g.title.toLowerCase() === raw.toLowerCase()
    );
    if (exactItem) {
      openItem(exactItem, false);
      return;
    }

    const directUrl = looksLikeWebUrl(raw);
    if (directUrl) {
      openWebUrl(directUrl, false);
      return;
    }

    submitWebSearch(raw, searchEngine);
  };

  const toggleBookmark = (itemId: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        await viewportContainerRef.current?.requestFullscreen?.();
      } catch {
        // CSS fullscreen fallback works
      }
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore
        }
      }
    }
  };

  const handleAddCustomItem = (item: GameEntry) => {
    setDeletedIds((prev) => prev.filter((id) => id !== item.id));
    setCustomItems((prev) => [...prev, item]);
  };

  const handleDeleteItem = (itemId: string) => {
    const isCustom = customItems.some((g) => g.id === itemId);
    if (isCustom) {
      setCustomItems((prev) => prev.filter((g) => g.id !== itemId));
    } else {
      setDeletedIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
    }
    setBookmarkedIds((prev) => prev.filter((id) => id !== itemId));
    setRecentIds((prev) => prev.filter((id) => id !== itemId));
    setTabs((prev) =>
      prev.map((t) =>
        t.history[t.historyIndex] === `noventra://item/${itemId}`
          ? { ...t, history: [...t.history, NEWTAB_URL], historyIndex: t.history.length }
          : t
      )
    );
  };

  const requestDeleteItem = (itemId: string) => {
    const found = allItems.find((g) => g.id === itemId) || null;
    if (found) setPendingDeleteItem(found);
  };

  const confirmDeleteItem = () => {
    if (!pendingDeleteItem) return;
    handleDeleteItem(pendingDeleteItem.id);
    setPendingDeleteItem(null);
  };

  const handleRestoreDefaults = () => {
    setDeletedIds([]);
  };

  const bookmarkedItems = useMemo(
    () =>
      bookmarkedIds
        .map((id) => allItems.find((g) => g.id === id))
        .filter((g): g is GameEntry => Boolean(g)),
    [bookmarkedIds, allItems]
  );

  const canGoBack = Boolean(activeTab && activeTab.historyIndex > 0);
  const canGoForward = Boolean(activeTab && activeTab.historyIndex < activeTab.history.length - 1);
  const activeSection: NavSection = parsedRoute.type === 'newtab' ? parsedRoute.section : 'Home';

  if (authChecking) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#FAF5FF] text-[#1E1033] dark:bg-[#120B21] dark:text-[#F3E8FF]">
        <NoventraLogo className="h-14 w-14 animate-pulse rounded-2xl" />
      </div>
    );
  }

  if (!authUser) {
    return (
      <AccountSelectScreen
        isDark={isDark}
        initialMessage={authScreenMessage}
        onToggleTheme={() => setIsDark((d) => !d)}
        onAuthenticated={handleAccountAuthenticated}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#EDE9FE] text-[#1E1033] dark:bg-[#120B21] dark:text-[#F3E8FF]">
      <AnimatePresence>
        {splashVisible && (
          <LoadingScreen
            progress={splashProgress}
            statusLabel={splashStatus}
            onSkip={() => setSplashVisible(false)}
          />
        )}
      </AnimatePresence>

      {/* Main workspace stays non-interactive while loading animation completes */}
      <div
        aria-hidden={splashVisible}
        className={`flex h-full w-full flex-col overflow-hidden ${
          splashVisible ? 'pointer-events-none select-none' : ''
        }`}
      >

      {/* Chrome Tab Strip */}
      <div className="relative z-30 flex h-[40px] shrink-0 items-end gap-1 bg-[#DDD6FE] px-2.5 pt-1.5 select-none dark:bg-[#120B21]">
        <div className="mb-1.5 flex shrink-0 items-center gap-1.5 px-1.5">
          <NoventraLogo className="h-5 w-5 rounded-md" />
          <span className="hidden text-xs font-bold tracking-tight text-[#4C1D95] dark:text-[#E9D5FF] sm:inline">
            Noventra
          </span>
        </div>

        <div className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto">
          {tabs.map((tab) => {
            const tabUrl = tab.history[tab.historyIndex];
            const route = parseTabRoute(tabUrl);
            const tabItem =
              route.type === 'item' ? allItems.find((g) => g.id === route.id) || null : null;
            const isActive = tab.tabId === activeTab?.tabId;

            let tabTitle = 'New Tab';
            if (tabItem) tabTitle = tabItem.title;
            else if (route.type === 'admin')
              tabTitle = 'Owner Console';
            else if (route.type === 'staff')
              tabTitle = 'Admin Hub';
            else if (route.type === 'web') {
              try {
                tabTitle = new URL(route.webUrl).hostname.replace(/^www\./, '');
              } catch {
                tabTitle = route.webUrl;
              }
            } else if (route.type === 'search') tabTitle = `${route.query} · Search`;
            else if (route.type === 'newtab' && route.section !== 'Home') tabTitle = route.section;

            return (
              <div
                key={tab.tabId}
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
                onClick={() => setActiveTabId(tab.tabId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setActiveTabId(tab.tabId);
                }}
                className={`group relative flex h-[34px] max-w-[220px] min-w-[120px] flex-1 cursor-pointer items-center justify-between gap-2 px-3 text-xs transition-colors ${
                  isActive
                    ? 'z-10 rounded-t-[10px] bg-white font-semibold text-[#2E1065] shadow-[0_-1px_4px_rgba(76,29,149,0.1)] dark:bg-[#23193D] dark:text-white'
                    : 'rounded-t-[8px] text-[#5B4B7A] hover:bg-[#C4B5FD]/50 dark:text-[#C4B5FD] dark:hover:bg-[#1D1333]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {tabItem ? (
                    <GameArtwork
                      iconType={tabItem.iconType}
                      accentColor={tabItem.accentColor}
                      title={tabItem.title}
                      thumbnailUrl={tabItem.thumbnailUrl}
                      variant="favicon"
                    />
                  ) : route.type === 'admin' ? (
                    <Crown className="h-3.5 w-3.5 shrink-0 text-yellow-500 dark:text-yellow-400" />
                  ) : route.type === 'staff' ? (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                  ) : route.type === 'web' ? (
                    <Globe className="h-3.5 w-3.5 shrink-0 text-[#7C3AED] dark:text-[#C084FC]" />
                  ) : route.type === 'search' ? (
                    <SearchEngineLogo engine={route.engine} className="h-3.5 w-3.5 shrink-0" />
                  ) : route.type === 'newtab' && route.section !== 'Home' ? (
                    <SectionLogo section={route.section} className="h-3.5 w-3.5 shrink-0 text-[#7C3AED] dark:text-[#C084FC]" />
                  ) : (
                    <NoventraLogo className="h-3.5 w-3.5 shrink-0 rounded-[4px]" />
                  )}
                  <span className="truncate">{tabTitle}</span>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleCloseTab(e, tab.tabId)}
                  aria-label="Close tab"
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full opacity-75 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/15"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={handleNewTab}
            aria-label="New Tab"
            title="New Tab"
            className="mb-1 ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#4C1D95] hover:bg-black/10 dark:text-[#DDD6FE] dark:hover:bg-white/10"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Chrome Navigation & Omnibox Toolbar */}
      <div className="relative z-30 flex h-[46px] shrink-0 items-center gap-2 bg-white px-3 dark:bg-[#23193D]">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleBack}
            disabled={!canGoBack}
            aria-label="Back"
            title="Back"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] disabled:opacity-35 disabled:hover:bg-transparent dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleForward}
            disabled={!canGoForward}
            aria-label="Forward"
            title="Forward"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] disabled:opacity-35 disabled:hover:bg-transparent dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleReload}
            aria-label="Reload"
            title="Reload"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleHome}
            aria-label="Home"
            title="Noventra Home"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>

        {/* Omnibox with Google / DuckDuckGo Switcher */}
        <form onSubmit={handleOmniboxSubmit} className="relative flex min-w-0 flex-1 items-center">
          <div className="flex h-[32px] w-full items-center gap-2 rounded-full bg-[#F3E8FF] px-2.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#7C3AED] dark:bg-[#140D24] dark:focus-within:bg-[#140D24] dark:focus-within:ring-[#A855F7]">
            <button
              type="button"
              onClick={() => setSearchEngine((e) => (e === 'google' ? 'duckduckgo' : 'google'))}
              title={`Search engine: ${searchEngine === 'google' ? 'Google' : 'DuckDuckGo'} (click to switch)`}
              aria-label="Switch search engine between Google and DuckDuckGo"
              className="flex h-6 shrink-0 items-center gap-1 rounded-full bg-white px-2 text-[11px] font-semibold text-[#4C1D95] shadow-xs hover:bg-[#FAF5FF] dark:bg-[#23193D] dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
            >
              <SearchEngineLogo engine={searchEngine} className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {searchEngine === 'google' ? 'Google' : 'DuckDuckGo'}
              </span>
            </button>

            {(activeItem || parsedRoute.type === 'web') && (
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#7C3AED] dark:text-[#C084FC]" />
            )}

            <input
              type="text"
              value={omniboxValue}
              onChange={(e) => setOmniboxValue(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Address and search bar"
              placeholder={`Search ${searchEngine === 'google' ? 'Google' : 'DuckDuckGo'} or enter any website URL...`}
              className="w-full min-w-0 bg-transparent text-[13px] text-[#1E1033] outline-none placeholder:text-[#6B5B8A] dark:text-white dark:placeholder:text-[#A78BFA]"
            />

            {activeItem && (
              <button
                type="button"
                onClick={() => toggleBookmark(activeItem.id)}
                aria-label={
                  bookmarkedIds.includes(activeItem.id) ? 'Remove bookmark' : 'Bookmark'
                }
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    bookmarkedIds.includes(activeItem.id)
                      ? 'fill-[#7C3AED] text-[#7C3AED] dark:fill-[#C084FC] dark:text-[#C084FC]'
                      : 'text-[#6B5B8A] dark:text-[#C4B5FD]'
                  }`}
                />
              </button>
            )}
          </div>
        </form>

        {/* Right Toolbar Actions */}
        <div className="flex shrink-0 items-center gap-1">
          {/* Noventra Unblocker Extension Button & Popover */}
          <div ref={extensionMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setCreatorOpen(false);
                setExtensionOpen((v) => !v);
              }}
              title="Noventra Unblocker Extension"
              aria-label="Noventra Unblocker Extension"
              aria-expanded={extensionOpen}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors ${
                unblockerSettings.enabled
                  ? 'bg-[#F3E8FF] text-[#5B21B6] hover:bg-[#E9D5FF] dark:bg-[#2E1D50] dark:text-[#E9D5FF] dark:hover:bg-[#3A2466]'
                  : 'text-[#6B5B8A] hover:bg-[#F3E8FF] dark:text-[#C4B5FD] dark:hover:bg-[#34245C]'
              }`}
            >
              <Puzzle className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Unblocker</span>
              <span
                className={`text-[10px] font-bold uppercase ${
                  unblockerSettings.enabled
                    ? 'text-[#16A34A] dark:text-[#4ADE80]'
                    : 'text-[#9CA3AF]'
                }`}
              >
                {unblockerSettings.enabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <AnimatePresence>
              {extensionOpen && (
                <motion.div
                  role="dialog"
                  aria-label="Noventra Unblocker Extension"
                  initial={{ opacity: 0, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="absolute right-0 z-50 mt-2.5 w-80 rounded-2xl border border-[#DDD6FE] bg-white/95 p-4 text-[#1E1033] shadow-2xl backdrop-blur-xl dark:border-[#4C2E82] dark:bg-[#1B1230]/95 dark:text-[#F3E8FF]"
                >
                  <div className="flex items-center justify-between border-b border-[#EDE9FE] pb-3 dark:border-[#2F214F]">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#7C3AED] text-white">
                        {unblockerSettings.enabled ? (
                          <ShieldCheck className="h-4 w-4" />
                        ) : (
                          <ShieldOff className="h-4 w-4" />
                        )}
                      </span>
                      <div>
                        <div className="text-xs font-bold">Noventra Unblocker</div>
                        <div className="text-[11px] text-[#6B5B8A] dark:text-[#C4B5FD]">
                          {backendAvailable
                            ? 'Cloud Proxy Active'
                            : unblockerSettings.customGateway
                              ? 'Custom Gateway Active'
                              : 'Direct Frame Mode'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setUnblockerSettings((prev) => ({ ...prev, enabled: !prev.enabled }))
                      }
                      className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                        unblockerSettings.enabled
                          ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                          : 'bg-[#E5E7EB] text-[#374151] hover:bg-[#D1D5DB] dark:bg-[#2E1D50] dark:text-[#C4B5FD]'
                      }`}
                    >
                      {unblockerSettings.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>

                  {!hasPermission('unblocker') ? (
                    <div className="mt-3 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#92400E] dark:border-[#78350F] dark:bg-[#2B1F0A] dark:text-[#FCD34D]">
                      An administrator disabled Unblocker access for your account.
                    </div>
                  ) : (
                  <div className="mt-3 space-y-3">
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                        Routing Mode Across Noventra
                      </div>
                      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#F3E8FF] p-1 dark:bg-[#120B21]">
                        {(['auto', 'always', 'direct'] as UnblockerMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setUnblockerSettings((prev) => ({
                                ...prev,
                                enabled: m !== 'direct',
                                mode: m,
                              }))
                            }
                            className={`rounded-md py-1 text-[11px] font-semibold capitalize transition-colors ${
                              unblockerSettings.mode === m
                                ? 'bg-[#7C3AED] text-white shadow-xs'
                                : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                            }`}
                          >
                            {m === 'auto' ? 'Smart' : m === 'always' ? 'Force All' : 'Direct'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const target = extensionUrlInput.trim();
                        if (!target) return;
                        const direct = looksLikeWebUrl(target);
                        if (direct) {
                          openWebUrl(direct, false);
                        } else {
                          submitWebSearch(target, searchEngine);
                        }
                        setExtensionUrlInput('');
                        setExtensionOpen(false);
                      }}
                      className="space-y-1.5"
                    >
                      <label className="block text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                        Open Any Website Unblocked
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={extensionUrlInput}
                          onChange={(e) => setExtensionUrlInput(e.target.value)}
                          placeholder="https://youtube.com or search..."
                          className="min-w-0 flex-1 rounded-lg border border-[#DDD6FE] bg-[#FAF5FF] px-2.5 py-1.5 text-xs outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                        />
                        <button
                          type="submit"
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                        >
                          Go
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                    </form>

                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                        Quick Launch Inside Noventra
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { label: 'YouTube', id: 'youtube' },
                          { label: 'TikTok', id: 'tiktok' },
                          { label: 'Snapchat', id: 'snapchat' },
                          { label: 'Discord', id: 'discord' },
                          { label: 'Spotify', id: 'spotify' },
                          { label: 'ChatGPT', id: 'chatgpt' },
                        ].map((shortcut) => {
                          const targetItem = allItems.find((i) => i.id === shortcut.id);
                          return (
                            <button
                              key={shortcut.id}
                              type="button"
                              onClick={() => {
                                if (targetItem) {
                                  openItem(targetItem, false);
                                  setExtensionOpen(false);
                                }
                              }}
                              className="rounded-lg border border-[#EDE9FE] bg-[#FAF5FF] px-2 py-1.5 text-[11px] font-medium text-[#2E1065] transition-colors hover:border-[#8B5CF6] hover:bg-[#F3E8FF] dark:border-[#2F214F] dark:bg-[#120B21] dark:text-[#E9D5FF] dark:hover:bg-[#2E1D50]"
                            >
                              {shortcut.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {hasGatewayPerk ? (
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                          Custom Proxy Gateway (SPECIAL Perk)
                        </label>
                        <input
                          type="url"
                          value={unblockerSettings.customGateway}
                          onChange={(e) =>
                            setUnblockerSettings((prev) => ({
                              ...prev,
                              customGateway: e.target.value,
                            }))
                          }
                          placeholder="https://your-proxy.example/api/web?url="
                          className="w-full rounded-lg border border-[#DDD6FE] bg-[#FAF5FF] px-2.5 py-1.5 font-mono text-[11px] outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
                        />
                      </div>
                    ) : (
                      <div className="rounded-lg border border-[#EDE9FE] bg-[#FAF5FF] px-2.5 py-2 text-[11px] text-[#6B5B8A] dark:border-[#2F214F] dark:bg-[#120B21] dark:text-[#A78BFA]">
                        Custom Proxy Gateways &amp; Workspace Presets require the{' '}
                        <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                          SPECIAL
                        </span>{' '}
                        role.
                      </div>
                    )}
                  </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* SPECIAL Perks Popover (Cosmic Themes, Tab Cloaker, Theater Dimmer, Roulette & Presets) */}
          {hasAnySpecialToolbarPerk && (
            <div ref={perksMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setCreatorOpen(false);
                  setExtensionOpen(false);
                  setAccountMenuOpen(false);
                  setPerksMenuOpen((v) => !v);
                }}
                title="SPECIAL Perks & Customization"
                aria-label="SPECIAL Perks & Customization"
                aria-expanded={perksMenuOpen}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/12 px-2.5 text-xs font-bold text-cyan-700 transition-colors hover:bg-cyan-500/20 dark:border-cyan-400/35 dark:bg-cyan-400/15 dark:text-cyan-300 dark:hover:bg-cyan-400/25"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden lg:inline whitespace-nowrap">Perks</span>
              </button>

              <AnimatePresence>
                {perksMenuOpen && (
                  <motion.div
                    role="dialog"
                    aria-label="SPECIAL Perks"
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="absolute right-0 z-50 mt-2.5 w-80 space-y-3.5 rounded-2xl border border-cyan-500/35 bg-white/95 p-4 text-[#1E1033] shadow-2xl backdrop-blur-xl dark:border-cyan-400/30 dark:bg-[#1B1230]/95 dark:text-[#F3E8FF]"
                  >
                    <div className="flex items-center justify-between border-b border-[#EDE9FE] pb-2.5 dark:border-[#2F214F]">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-300">
                          <Sparkles className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-xs font-bold">SPECIAL Perks</div>
                          <div className="text-[10px] text-[#6B5B8A] dark:text-[#C4B5FD]">
                            Personalize visuals, privacy &amp; tabs
                          </div>
                        </div>
                      </div>
                    </div>

                    {hasThemesPerk && (
                      <div>
                        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                          <Palette className="h-3.5 w-3.5 text-cyan-500" />
                          <span>Cosmic Background Theme</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {(
                            [
                              { id: 'violet', label: 'Violet', dot: '#8B5CF6' },
                              { id: 'cyan', label: 'Cyan', dot: '#06B6D4' },
                              { id: 'crimson', label: 'Rose', dot: '#F43F5E' },
                              { id: 'emerald', label: 'Jade', dot: '#10B981' },
                              { id: 'gold', label: 'Gold', dot: '#F59E0B' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setCosmicTheme(opt.id)}
                              className={`flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[10px] font-semibold transition-colors ${
                                effectiveCosmicTheme === opt.id
                                  ? 'border-cyan-500 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                                  : 'border-[#EDE9FE] text-[#5B4B7A] hover:bg-[#FAF5FF] dark:border-[#2F214F] dark:text-[#C4B5FD] dark:hover:bg-[#23193D]'
                              }`}
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-full"
                                style={{ backgroundColor: opt.dot }}
                              />
                              <span>{opt.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {hasTheaterPerk && (
                      <div className="space-y-2 border-t border-[#EDE9FE] pt-3 dark:border-[#2F214F]">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                            <EyeOff className="h-3.5 w-3.5 text-cyan-500" />
                            <span>Tab Title Cloak</span>
                          </div>
                          <select
                            value={effectiveCloakPreset}
                            onChange={(e) => setCloakPreset(e.target.value as CloakPreset)}
                            aria-label="Tab Title Cloak"
                            className="h-7 rounded-lg border border-[#DDD6FE] bg-[#FAF5FF] px-2 text-[11px] font-semibold outline-none focus:border-cyan-500 dark:border-[#3A2863] dark:bg-[#120B21] dark:text-white"
                          >
                            <option value="none">Normal (Noventra)</option>
                            <option value="docs">Google Docs</option>
                            <option value="classroom">Google Classroom</option>
                            <option value="wikipedia">Wikipedia</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                            <Clapperboard className="h-3.5 w-3.5 text-cyan-500" />
                            <span>Cinema Theater Frame</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCinemaDimmer((d) => !d)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              effectiveCinemaDimmer
                                ? 'bg-cyan-600 text-white'
                                : 'bg-[#EDE9FE] text-[#4C1D95] dark:bg-[#2E1D50] dark:text-[#DDD6FE]'
                            }`}
                          >
                            {effectiveCinemaDimmer ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      </div>
                    )}

                    {hasGatewayPerk && (
                      <div className="space-y-2 border-t border-[#EDE9FE] pt-3 dark:border-[#2F214F]">
                        <div className="text-[11px] font-semibold text-[#5B4B7A] dark:text-[#C4B5FD]">
                          Quick Tools &amp; Tab Presets
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={handleSaveWorkspaceTabs}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#FAF5FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#2E1065] hover:border-cyan-500 dark:border-[#3A2863] dark:bg-[#120B21] dark:text-[#E9D5FF]"
                          >
                            <BookmarkCheck className="h-3.5 w-3.5 text-cyan-500" />
                            Save Tabs ({tabs.length})
                          </button>
                          <button
                            type="button"
                            disabled={savedWorkspaceCount === 0}
                            onClick={handleRestoreWorkspaceTabs}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#FAF5FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#2E1065] hover:border-cyan-500 disabled:opacity-45 dark:border-[#3A2863] dark:bg-[#120B21] dark:text-[#E9D5FF]"
                          >
                            Restore ({savedWorkspaceCount})
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={handleSpinRandomGame}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
                        >
                          <Dices className="h-3.5 w-3.5" />
                          Spin a Random Game
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (!hasPermission('custom_links')) return;
              setAddModalOpen(true);
            }}
            disabled={!hasPermission('custom_links')}
            title={
              hasPermission('custom_links')
                ? 'Add by Link or HTML'
                : 'Custom Links disabled for your account'
            }
            aria-label="Add by Link or HTML"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] disabled:opacity-35 dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
          >
            <Plus className="h-4 w-4" />
          </button>

          {activeItem && (
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            title={isDark ? 'Switch to Light Purple Theme' : 'Switch to Dark Purple Theme'}
            aria-label="Toggle theme"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Separate OWNER Console / ADMIN Operations Hub Option */}
          {(isOwnerUser || isStaffUser) && (
            <button
              type="button"
              onClick={openRoleConsole}
              title={
                isOwnerUser
                  ? 'Open Private Owner Control Panel'
                  : 'Open Admin Operations Hub'
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap ${
                isOwnerUser
                  ? parsedRoute.type === 'admin'
                    ? 'border-yellow-500 bg-yellow-400 text-[#1A1205] shadow-xs'
                    : 'border-yellow-500/60 bg-yellow-400/15 text-yellow-600 hover:bg-yellow-400/25 dark:border-yellow-400/50 dark:bg-yellow-400/15 dark:text-yellow-400 dark:hover:bg-yellow-400/25'
                  : parsedRoute.type === 'staff'
                    ? 'border-red-600 bg-red-600 text-white shadow-xs'
                    : 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-400 dark:hover:bg-red-900/60'
              }`}
            >
              {isOwnerUser ? (
                <Crown className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{isOwnerUser ? 'OWNER' : 'ADMIN HUB'}</span>
            </button>
          )}

          {/* Authenticated Account Control */}
          {(() => {
            const roleVisual = getRoleDisplayProps(
              authUser.role,
              authUser.roleName,
              authUser.roleColor
            );
            const showVipAccountGlow = hasVipFlairPerk && !roleVisual.isOwner;
            return (
              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setCreatorOpen(false);
                    setExtensionOpen(false);
                    setPerksMenuOpen(false);
                    setAccountMenuOpen((v) => !v);
                  }}
                  aria-expanded={accountMenuOpen}
                  className={`inline-flex h-9 items-center gap-2 rounded-full bg-[#F3E8FF] px-3 text-left transition-colors hover:bg-[#E9D5FF] whitespace-nowrap dark:bg-[#2E1D50] dark:hover:bg-[#3A2466] ${
                    showVipAccountGlow
                      ? 'ring-2 ring-cyan-400/70 shadow-[0_0_16px_rgba(6,182,212,0.35)]'
                      : ''
                  }`}
                >
                  {roleVisual.isOwner ? (
                    <Crown className="h-3.5 w-3.5 shrink-0 text-yellow-500 dark:text-yellow-400" />
                  ) : roleVisual.isAdmin ? (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                  ) : roleVisual.isSpecial || showVipAccountGlow ? (
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-500 dark:text-cyan-400" />
                  ) : (
                    <User
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: roleVisual.hex }}
                    />
                  )}
                  <div className="leading-tight">
                    <div
                      className={`text-[9px] font-bold uppercase tracking-wider ${roleVisual.textClass}`}
                      style={roleVisual.textClass ? undefined : { color: roleVisual.hex }}
                    >
                      {roleVisual.label}
                    </div>
                    <div className="max-w-[96px] truncate text-[11px] font-semibold text-[#1E1033] dark:text-white">
                      {authUser.username}
                    </div>
                  </div>
                </button>

                <AnimatePresence>
                  {accountMenuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                      className="absolute right-0 z-50 mt-2.5 w-60 overflow-hidden rounded-2xl border border-[#DDD6FE] bg-white p-2 text-[#1E1033] shadow-2xl dark:border-[#4C2E82] dark:bg-[#1B1230] dark:text-[#F3E8FF]"
                    >
                      <div className="border-b border-[#EDE9FE] px-3 py-2.5 dark:border-[#2F214F]">
                        <RankUsernameStack
                          role={authUser.role}
                          roleName={authUser.roleName}
                          roleColor={authUser.roleColor}
                          username={authUser.username}
                          align="left"
                        />
                      </div>

                      <div className="mt-1 space-y-0.5">
                        {(isOwnerUser || isStaffUser) && (
                          <button
                            type="button"
                            onClick={openRoleConsole}
                            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-extrabold uppercase tracking-wider transition-colors ${
                              isOwnerUser
                                ? 'text-yellow-600 hover:bg-yellow-50 dark:text-yellow-400 dark:hover:bg-yellow-950/30'
                                : 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'
                            }`}
                          >
                            {isOwnerUser ? (
                              <Crown className="h-4 w-4 shrink-0" />
                            ) : (
                              <ShieldCheck className="h-4 w-4 shrink-0" />
                            )}
                            <span>{isOwnerUser ? 'OWNER' : 'ADMIN HUB'}</span>
                          </button>
                        )}

                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setAccountModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-[#F3E8FF] dark:hover:bg-[#2E1D50]"
                    >
                      <KeyRound className="h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#C084FC]" />
                      <span>Account & Password</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] dark:text-[#FCA5A5] dark:hover:bg-[#2A1215]"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      <span>Sign Out / Switch Account</span>
                    </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            );
          })()}

          {/* Top-Right Profile / Creator Button */}
          <div ref={creatorMenuRef} className="relative ml-0.5">
            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setExtensionOpen(false);
                setAccountMenuOpen(false);
                setCreatorOpen((v) => !v);
              }}
              title="Noventra Creator"
              aria-label="Open creator credits"
              aria-expanded={creatorOpen}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#5B21B6] text-white shadow-sm ring-2 ring-[#DDD6FE] transition-shadow hover:shadow-md dark:ring-[#4C2E82]"
            >
              <User className="h-4 w-4" />
            </motion.button>

            <AnimatePresence>
              {creatorOpen && (
                <motion.div
                  role="dialog"
                  aria-label="Creator Credits"
                  initial={{ opacity: 0, y: -10, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className="absolute right-0 z-50 mt-2.5 w-72 overflow-hidden rounded-3xl border border-[#D8B4FE] bg-white/95 p-5 text-[#1E1033] shadow-[0_20px_50px_rgba(88,28,135,0.28)] backdrop-blur-xl dark:border-[#5B3D99] dark:bg-[#1B1130]/95 dark:text-[#F3E8FF] dark:shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
                >
                  <motion.div
                    aria-hidden="true"
                    animate={{ x: ['-30%', '130%'] }}
                    transition={{ repeat: Infinity, duration: 3.2, ease: 'easeInOut' }}
                    className="pointer-events-none absolute top-0 left-0 h-1 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#A855F7] to-transparent opacity-90"
                  />

                  <button
                    type="button"
                    onClick={() => setCreatorOpen(false)}
                    aria-label="Close credits"
                    className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full text-[#6B5B8A] transition-colors hover:bg-[#F3E8FF] hover:text-[#2E1065] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50] dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>

                  <div className="flex flex-col items-center text-center">
                    <motion.div
                      initial={{ rotate: -12, scale: 0.8 }}
                      animate={{ rotate: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 18, delay: 0.05 }}
                      className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#A855F7] via-[#7C3AED] to-[#4C1D95] text-white shadow-lg shadow-[#7C3AED]/30"
                    >
                      <motion.span
                        animate={{ scale: [1, 1.12, 1], opacity: [0.45, 0.15, 0.45] }}
                        transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
                        className="absolute inset-0 rounded-2xl ring-2 ring-[#C084FC]"
                      />
                      <User className="h-8 w-8" />
                    </motion.div>

                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F3E8FF] px-3 py-1 text-[10px] font-bold tracking-wider text-[#6D28D9] uppercase dark:bg-[#2E1D50] dark:text-[#D8B4FE]">
                      <Sparkles className="h-3 w-3" />
                      Noventra
                    </div>

                    <motion.p
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.12, duration: 0.25 }}
                      className="mt-3 text-base font-extrabold tracking-tight text-[#2E1065] dark:text-white"
                    >
                      Made by: Mohamad(XR7X)
                    </motion.p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Chrome Bookmarks Bar */}
      <div className="relative z-30 flex h-[32px] shrink-0 items-center gap-1 overflow-x-auto border-b border-[#DDD6FE] bg-white px-3 text-xs dark:border-[#34245C] dark:bg-[#23193D]">
        {bookmarkedItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={(e) => openItem(item, e.metaKey || e.ctrlKey)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] transition-colors ${
              activeItem?.id === item.id
                ? 'bg-[#7C3AED] font-semibold text-white'
                : 'text-[#4C3D6E] hover:bg-[#F3E8FF] dark:text-[#DDD6FE] dark:hover:bg-[#34245C]'
            }`}
          >
            <GameArtwork
              iconType={item.iconType}
              accentColor={item.accentColor}
              title={item.title}
              thumbnailUrl={item.thumbnailUrl}
              variant="favicon"
            />
            <span>{item.title}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => {
            if (!hasPermission('custom_links')) return;
            setAddModalOpen(true);
          }}
          disabled={!hasPermission('custom_links')}
          title={
            hasPermission('custom_links')
              ? 'Add by Link or HTML'
              : 'Custom Links disabled for your account'
          }
          aria-label="Add by Link or HTML"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] disabled:opacity-35 dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Main Browser Body: Left Navigation Rail + Content Viewport */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Google-style Left Navigation Menu (Games, Movies, Apps, Anime, AI) */}
        <aside
          aria-label="Noventra Menu"
          className={`relative z-20 flex shrink-0 flex-col border-r border-[#DDD6FE] bg-[#FAF5FF] transition-all duration-150 dark:border-[#34245C] dark:bg-[#19112C] ${
            sidebarCollapsed ? 'w-[68px]' : 'w-[208px]'
          }`}
        >
          <div className="flex items-center justify-between px-3 py-3">
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => selectSection('Home')}
                className="flex items-center gap-2 text-left"
              >
                <NoventraLogo className="h-6 w-6 rounded-lg" />
                <span className="text-[15px] font-bold tracking-tight text-[#2E1065] dark:text-white">
                  Noventra
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
              title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#EDE9FE] dark:text-[#E9D5FF] dark:hover:bg-[#2E1D50]"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="px-2.5 pb-2.5">
            <button
              type="button"
              onClick={() => {
                if (!hasPermission('custom_links')) return;
                setAddModalOpen(true);
              }}
              disabled={!hasPermission('custom_links')}
              title={
                hasPermission('custom_links')
                  ? 'Add by Link or HTML'
                  : 'Custom Links disabled for your account'
              }
              className={`flex items-center gap-2.5 rounded-2xl border border-[#DDD6FE] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#2E1065] shadow-sm transition-shadow hover:shadow-md disabled:opacity-45 dark:border-[#4C2E82] dark:bg-[#261942] dark:text-white ${
                sidebarCollapsed ? 'mx-auto h-11 w-11 justify-center px-0' : 'w-full'
              }`}
            >
              <Plus className="h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#C084FC]" />
              {!sidebarCollapsed && <span className="truncate">New</span>}
            </button>
          </div>

          <nav className="flex flex-1 flex-col gap-1 px-2.5 py-1 overflow-y-auto">
            {SIDEBAR_SECTIONS.map((sec) => {
              const isSelected = parsedRoute.type === 'newtab' && activeSection === sec;
              const isSoonSection = sec === 'Anime';
              return (
                <React.Fragment key={sec}>
                  {sec === 'Anime' && (
                    <div className="mt-2 border-t border-[#D8B4FE] pt-2 dark:border-[#3B2663]">
                      <div
                        className={`pb-1 font-extrabold tracking-widest text-[#7C3AED] uppercase dark:text-[#C084FC] ${
                          sidebarCollapsed ? 'text-center text-[9px]' : 'px-3 text-[10px]'
                        }`}
                      >
                        SOON
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSoonSection}
                    aria-disabled={isSoonSection}
                    onClick={() => {
                      if (!isSoonSection) selectSection(sec);
                    }}
                    title={isSoonSection ? `${sec} (Coming Soon)` : sec}
                    aria-current={!isSoonSection && isSelected ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-full px-3 py-2 text-[13px] font-semibold transition-colors ${
                      isSoonSection
                        ? 'cursor-not-allowed bg-transparent text-[#2E1065]/45 opacity-60 dark:text-[#F3E8FF]/45'
                        : isSelected
                          ? 'bg-[#6D28D9] text-white shadow-sm'
                          : 'bg-transparent text-[#2E1065] hover:bg-[#EDE9FE] dark:text-[#F3E8FF] dark:hover:bg-[#2B1B4A]'
                    } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                        isSelected
                          ? 'bg-[#5B21B6] text-white'
                          : 'bg-[#EDE9FE] text-[#6D28D9] dark:bg-[#2E1D50] dark:text-[#D8B4FE]'
                      }`}
                    >
                      <SectionLogo section={sec} className="h-4 w-4" />
                    </span>
                    {!sidebarCollapsed && (
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <span className="truncate">{sec}</span>
                        {isSoonSection && (
                          <span
                            className={`shrink-0 text-[9px] font-bold tracking-wider uppercase ${
                              isSelected
                                ? 'text-[#E9D5FF]'
                                : 'text-[#7C3AED] dark:text-[#C084FC]'
                            }`}
                          >
                            SOON
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>

          <div className="space-y-1 border-t border-[#EDE9FE] p-2.5 dark:border-[#34245C]">
            {(isOwnerUser || isStaffUser) && (
              <button
                type="button"
                onClick={openRoleConsole}
                title={isOwnerUser ? 'OWNER Control Panel' : 'ADMIN Operations Hub'}
                className={`flex w-full items-center gap-3 rounded-full px-3 py-2 text-[13px] font-extrabold uppercase tracking-wider transition-colors ${
                  isOwnerUser
                    ? parsedRoute.type === 'admin'
                      ? 'bg-yellow-400 text-[#1A1205] shadow-sm'
                      : 'text-yellow-600 hover:bg-yellow-50 dark:text-yellow-400 dark:hover:bg-yellow-950/30'
                    : parsedRoute.type === 'staff'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'
                } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
              >
                {isOwnerUser ? (
                  <Crown className="h-4 w-4 shrink-0" />
                ) : (
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                )}
                {!sidebarCollapsed && (
                  <span className="truncate">{isOwnerUser ? 'OWNER' : 'ADMIN HUB'}</span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => selectSection('Home')}
              title="Start"
              className={`flex w-full items-center gap-3 rounded-full px-3 py-2 text-[13px] font-semibold transition-colors ${
                parsedRoute.type === 'newtab' && activeSection === 'Home'
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'text-[#2E1065] hover:bg-[#EDE9FE] dark:text-[#F3E8FF] dark:hover:bg-[#2B1B4A]'
              } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
            >
              <Home className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">Start</span>}
            </button>
          </div>
        </aside>

        {/* Browser Content Viewport */}
        <main
          ref={viewportContainerRef}
          className={
            isFullscreen
              ? 'fixed inset-0 z-40 flex flex-col bg-[#130C21]'
              : 'relative min-w-0 flex-1 overflow-hidden'
          }
        >
          {parsedRoute.type === 'admin' ? (
            isOwnerUser ? (
              <AdminDashboard
                currentUser={authUser}
                onSessionExpired={handleSessionExpired}
                onRolesOrUsersChanged={refreshAuthenticatedUser}
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-[#FAF5FF] p-6 text-center dark:bg-[#140D24]">
                <div className="max-w-sm rounded-2xl border border-[#DDD6FE] bg-white p-6 dark:border-[#34245C] dark:bg-[#1E1433]">
                  <ShieldAlert className="mx-auto h-9 w-9 text-[#DC2626] dark:text-[#F87171]" />
                  <h2 className="mt-3 font-display text-base font-bold">
                    Owner Access Required
                  </h2>
                  <p className="mt-1.5 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
                    Only the authorized Owner account can access user, account, and role controls.
                  </p>
                  <button
                    type="button"
                    onClick={() => selectSection('Home')}
                    className="mt-4 rounded-lg bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                  >
                    Return Home
                  </button>
                </div>
              </div>
            )
          ) : parsedRoute.type === 'staff' ? (
            isOwnerUser || isStaffUser ? (
              <StaffConsole
                currentUser={authUser}
                items={allItems}
                backendAvailable={backendAvailable && hasPermission('unblocker')}
                unblockerSettings={
                  hasPermission('unblocker')
                    ? unblockerSettings
                    : { enabled: false, mode: 'direct', customGateway: '' }
                }
                onOpenItem={openItem}
                onOpenWebUrl={openWebUrl}
                onSelectSection={selectSection}
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-[#FAF5FF] p-6 text-center dark:bg-[#140D24]">
                <div className="max-w-sm rounded-2xl border border-[#DDD6FE] bg-white p-6 dark:border-[#34245C] dark:bg-[#1E1433]">
                  <ShieldAlert className="mx-auto h-9 w-9 text-[#DC2626] dark:text-[#F87171]" />
                  <h2 className="mt-3 font-display text-base font-bold">
                    Admin Operations Access Required
                  </h2>
                  <p className="mt-1.5 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
                    Only Admin or Owner accounts can access the Operations Hub.
                  </p>
                  <button
                    type="button"
                    onClick={() => selectSection('Home')}
                    className="mt-4 rounded-lg bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                  >
                    Return Home
                  </button>
                </div>
              </div>
            )
          ) : activeItem ? (
            (() => {
              const sec = activeItem.section || 'Games';
              const permKey: UserPermission =
                sec === 'Apps' ? 'apps' : sec === 'AI' ? 'ai' : 'games';
              if (!hasPermission(permKey)) {
                return (
                  <div className="flex h-full items-center justify-center bg-[#FAF5FF] p-6 text-center dark:bg-[#140D24]">
                    <div className="max-w-sm rounded-2xl border border-[#DDD6FE] bg-white p-6 dark:border-[#34245C] dark:bg-[#1E1433]">
                      <ShieldAlert className="mx-auto h-8 w-8 text-[#D97706] dark:text-[#FBBF24]" />
                      <h2 className="mt-3 font-display text-base font-bold">
                        Access Restricted
                      </h2>
                      <p className="mt-1.5 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
                        An administrator disabled {sec} access for your account.
                      </p>
                    </div>
                  </div>
                );
              }
              return (
                <GameViewport
                  game={activeItem}
                  reloadKey={activeTab?.reloadKey || 0}
                  isFullscreen={isFullscreen}
                  unblockerSettings={
                    hasPermission('unblocker')
                      ? {
                          ...unblockerSettings,
                          customGateway: hasGatewayPerk ? unblockerSettings.customGateway : '',
                        }
                      : { enabled: false, mode: 'direct', customGateway: '' }
                  }
                  backendAvailable={backendAvailable && hasPermission('unblocker')}
                  proxyTicket={proxyTicket}
                  cinemaDimmer={effectiveCinemaDimmer}
                  onReload={handleReload}
                  onToggleFullscreen={toggleFullscreen}
                  onOpenAddModal={() => {
                    if (hasPermission('custom_links')) setAddModalOpen(true);
                  }}
                  onOpenWebUrl={(webUrl) => openWebUrl(webUrl, false)}
                />
              );
            })()
          ) : parsedRoute.type === 'web' ? (
            !hasPermission('unblocker') ? (
              <div className="flex h-full items-center justify-center bg-[#FAF5FF] p-6 text-center dark:bg-[#140D24]">
                <div className="max-w-sm rounded-2xl border border-[#DDD6FE] bg-white p-6 dark:border-[#34245C] dark:bg-[#1E1433]">
                  <ShieldAlert className="mx-auto h-8 w-8 text-[#D97706] dark:text-[#FBBF24]" />
                  <h2 className="mt-3 font-display text-base font-bold">
                    Unblocker Access Restricted
                  </h2>
                  <p className="mt-1.5 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
                    An administrator disabled web unblocker access for your account.
                  </p>
                </div>
              </div>
            ) : (
              <WebViewport
                url={parsedRoute.webUrl}
                reloadKey={activeTab?.reloadKey || 0}
                unblockerSettings={{
                  ...unblockerSettings,
                  customGateway: hasGatewayPerk ? unblockerSettings.customGateway : '',
                }}
                backendAvailable={backendAvailable}
                proxyTicket={proxyTicket}
                onNavigateUrl={(nextUrl) => openWebUrl(nextUrl, false)}
                onReload={handleReload}
              />
            )
          ) : parsedRoute.type === 'search' ? (
            <SearchResultsPage
              key={`${parsedRoute.engine}-${parsedRoute.query}-${activeTab?.reloadKey || 0}`}
              query={parsedRoute.query}
              engine={parsedRoute.engine}
              items={allItems}
              onSearch={submitWebSearch}
              onChangeEngine={(eng) => {
                setSearchEngine(eng);
                submitWebSearch(parsedRoute.query, eng);
              }}
              onOpenItem={openItem}
              onOpenWebUrl={openWebUrl}
            />
          ) : (
            <NewTabPage
              items={allItems}
              activeSection={activeSection}
              recentIds={recentIds}
              bookmarkedIds={bookmarkedIds}
              searchEngine={searchEngine}
              deletedCount={deletedIds.length}
              loading={loading}
              error={error}
              cosmicTheme={effectiveCosmicTheme}
              maxShortcuts={hasShortcutsPerk ? 16 : 8}
              hasVipFlair={hasVipFlairPerk && !isOwnerUser}
              hasRoulette={hasGatewayPerk}
              onSelectSection={selectSection}
              onChangeSearchEngine={setSearchEngine}
              onSubmitWebSearch={submitWebSearch}
              onOpenGame={openItem}
              onToggleBookmark={toggleBookmark}
              onOpenAddModal={() => {
                if (hasPermission('custom_links')) setAddModalOpen(true);
              }}
              onDeleteItem={requestDeleteItem}
              onRestoreDefaults={handleRestoreDefaults}
            />
          )}
        </main>
      </div>

      {accountModalOpen && authUser && (
        <AccountModal
          user={authUser}
          onClose={() => setAccountModalOpen(false)}
        />
      )}

      {addModalOpen && (
        <AddGameModal
          onClose={() => setAddModalOpen(false)}
          onAddGame={handleAddCustomItem}
        />
      )}

      {pendingDeleteItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          onClick={() => setPendingDeleteItem(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#DDD6FE] bg-white p-6 text-[#1E1033] shadow-2xl dark:border-[#4C2E82] dark:bg-[#1E1433] dark:text-[#F3E8FF]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="delete-modal-title" className="text-base font-semibold">
              Are you sure you want to delete?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5B4B7A] dark:text-[#C4B5FD]">
              This will remove <strong className="text-[#1E1033] dark:text-white">{pendingDeleteItem.title}</strong> from {pendingDeleteItem.section || 'Games'}.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteItem(null)}
                className="rounded-full border border-[#DDD6FE] px-4 py-2 text-xs font-medium hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:hover:bg-[#2E1D50]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteItem}
                className="rounded-full bg-[#DC2626] px-5 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
