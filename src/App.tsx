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
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BrowserTab, GameEntry, NavSection, SearchEngine } from './types/game';
import { GameArtwork } from './components/GameArtwork';
import { NewTabPage } from './components/NewTabPage';
import { GameViewport } from './components/GameViewport';
import { SearchResultsPage } from './components/SearchResultsPage';
import { WebViewport } from './components/WebViewport';
import { AddGameModal } from './components/AddGameModal';
import { NoventraLogo, SearchEngineLogo, SectionLogo } from './components/SectionLogos';

const STORAGE_BOOKMARKS = 'noventra_bookmarks_v1';
const STORAGE_RECENTS = 'noventra_recents_v1';
const STORAGE_CUSTOM_GAMES = 'noventra_custom_items_v1';
const STORAGE_DELETED_ITEMS = 'noventra_deleted_items_v1';
const STORAGE_THEME = 'noventra_theme_v1';
const STORAGE_ENGINE = 'noventra_search_engine_v1';

const NEWTAB_URL = 'noventra://newtab';
const SIDEBAR_SECTIONS: Array<Exclude<NavSection, 'Home'>> = [
  'Games',
  'Movies',
  'Apps',
  'Anime',
  'AI',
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
  | { type: 'web'; webUrl: string } {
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
    if (sec === 'Games' || sec === 'AI') {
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

function resolveAppUrl(rawUrl: string): string {
  if (!rawUrl || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) return rawUrl;
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${rawUrl.slice(1)}`;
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

  const [isFullscreen, setIsFullscreen] = useState(false);
  const viewportContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!creatorOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (creatorMenuRef.current && !creatorMenuRef.current.contains(e.target as Node)) {
        setCreatorOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCreatorOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [creatorOpen]);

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
    let cancelled = false;
    async function loadAllCatalogs() {
      try {
        setLoading(true);
        const gameCatalogRes = await fetch(resolveAppUrl('/games/catalog.json'));
        if (!gameCatalogRes.ok) throw new Error('Failed to load game catalog');
        const gameCatalog: { games: string[] } = await gameCatalogRes.json();

        const loadedGames = await Promise.all(
          gameCatalog.games.map(async (jsonPath) => {
            const r = await fetch(resolveAppUrl(jsonPath));
            if (!r.ok) throw new Error(`Failed to load ${jsonPath}`);
            const data: GameEntry = await r.json();
            return {
              ...data,
              iframeUrl: resolveAppUrl(data.iframeUrl),
              thumbnailUrl: data.thumbnailUrl ? resolveAppUrl(data.thumbnailUrl) : undefined,
              section: 'Games' as const,
              jsonPath,
            };
          })
        );

        const sectionFiles = [
          '/catalogs/movies.json',
          '/catalogs/apps.json',
          '/catalogs/anime.json',
          '/catalogs/ai.json',
        ];
        const sectionResults = await Promise.all(
          sectionFiles.map(async (path) => {
            const r = await fetch(resolveAppUrl(path));
            if (!r.ok) return [];
            const data: { items?: GameEntry[] } = await r.json();
            return (data.items || []).map((item) => ({
              ...item,
              iframeUrl: resolveAppUrl(item.iframeUrl),
              thumbnailUrl: item.thumbnailUrl ? resolveAppUrl(item.thumbnailUrl) : undefined,
              jsonPath: path,
            }));
          })
        );

        if (!cancelled) {
          setBuiltInItems([...loadedGames, ...sectionResults.flat()]);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load Noventra catalogs');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadAllCatalogs();
    return () => {
      cancelled = true;
    };
  }, []);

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

  useEffect(() => {
    setOmniboxValue(parsedRoute.type === 'web' ? parsedRoute.webUrl : currentUrl);
    if (activeItem) {
      document.title = `${activeItem.title} - Noventra`;
    } else if (parsedRoute.type === 'web') {
      document.title = `${parsedRoute.webUrl} - Noventra`;
    } else if (parsedRoute.type === 'search') {
      document.title = `${parsedRoute.query} - Noventra Search`;
    } else if (parsedRoute.type === 'newtab' && parsedRoute.section !== 'Home') {
      document.title = `${parsedRoute.section} - Noventra`;
    } else {
      document.title = 'New Tab - Noventra';
    }
  }, [currentUrl, activeItem, parsedRoute]);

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
      navigateTab(activeTab.tabId, raw);
      return;
    }

    const secMatch = (['Games', 'AI'] as const).find(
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

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#EDE9FE] text-[#1E1033] dark:bg-[#120B21] dark:text-[#F3E8FF]">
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
                      variant="favicon"
                    />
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
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            title="Add by Link or HTML"
            aria-label="Add by Link or HTML"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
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

          {/* Top-Right Profile / Creator Button */}
          <div ref={creatorMenuRef} className="relative ml-0.5">
            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setCreatorOpen((v) => !v)}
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
              variant="favicon"
            />
            <span>{item.title}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          title="Add by Link or HTML"
          aria-label="Add by Link or HTML"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#4C1D95] hover:bg-[#F3E8FF] dark:text-[#E9D5FF] dark:hover:bg-[#34245C]"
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
              onClick={() => setAddModalOpen(true)}
              title="Add by Link or HTML"
              className={`flex items-center gap-2.5 rounded-2xl border border-[#DDD6FE] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#2E1065] shadow-sm transition-shadow hover:shadow-md dark:border-[#4C2E82] dark:bg-[#261942] dark:text-white ${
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
              const isSoonSection = sec === 'Movies' || sec === 'Apps' || sec === 'Anime';
              return (
                <React.Fragment key={sec}>
                  {sec === 'Movies' && (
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

                  {sec === 'AI' && (
                    <div className="my-2 border-t border-[#D8B4FE] dark:border-[#3B2663]" />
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

          <div className="border-t border-[#EDE9FE] p-2.5 dark:border-[#34245C]">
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
          {activeItem ? (
            <GameViewport
              game={activeItem}
              reloadKey={activeTab?.reloadKey || 0}
              isFullscreen={isFullscreen}
              onReload={handleReload}
              onToggleFullscreen={toggleFullscreen}
              onOpenAddModal={() => setAddModalOpen(true)}
            />
          ) : parsedRoute.type === 'web' ? (
            <WebViewport
              url={parsedRoute.webUrl}
              reloadKey={activeTab?.reloadKey || 0}
              onNavigateUrl={(nextUrl) => openWebUrl(nextUrl, false)}
              onReload={handleReload}
            />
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
              onSelectSection={selectSection}
              onChangeSearchEngine={setSearchEngine}
              onSubmitWebSearch={submitWebSearch}
              onOpenGame={openItem}
              onToggleBookmark={toggleBookmark}
              onOpenAddModal={() => setAddModalOpen(true)}
              onDeleteItem={requestDeleteItem}
              onRestoreDefaults={handleRestoreDefaults}
            />
          )}
        </main>
      </div>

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
  );
}
