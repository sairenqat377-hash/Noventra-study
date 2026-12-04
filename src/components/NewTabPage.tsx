import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Star,
  ExternalLink,
  Trash2,
  Sparkles,
  Play,
  ArrowUpRight,
  Dices,
} from 'lucide-react';
import { GameEntry, NavSection, SearchEngine } from '../types/game';
import { GameArtwork } from './GameArtwork';
import { NoventraLogo, SearchEngineLogo, SectionLogo } from './SectionLogos';
import { CosmicTheme, LivelyBackground } from './LivelyBackground';

interface NewTabPageProps {
  items: GameEntry[];
  activeSection: NavSection;
  recentIds: string[];
  bookmarkedIds: string[];
  searchEngine: SearchEngine;
  deletedCount: number;
  loading: boolean;
  error: string | null;
  cosmicTheme?: CosmicTheme;
  maxShortcuts?: number;
  hasVipFlair?: boolean;
  hasRoulette?: boolean;
  onSelectSection: (section: NavSection) => void;
  onChangeSearchEngine: (engine: SearchEngine) => void;
  onSubmitWebSearch: (query: string, engine: SearchEngine) => void;
  onOpenGame: (game: GameEntry, newTab?: boolean) => void;
  onToggleBookmark: (gameId: string) => void;
  onOpenAddModal: () => void;
  onDeleteItem: (gameId: string) => void;
  onRestoreDefaults: () => void;
}

const MENU_SECTIONS: Array<Exclude<NavSection, 'Home'>> = [
  'Games',
  'Apps',
  'Movies',
  'AI',
  'Anime',
];

const DEFAULT_PINNED_IDS = [
  'subway-surfers',
  'roblox',
  'youtube',
  'tiktok',
  'snapchat',
  'discord',
  'chatgpt',
  'eaglercraft-26-2',
];

export const NewTabPage: React.FC<NewTabPageProps> = ({
  items,
  activeSection,
  recentIds,
  bookmarkedIds,
  searchEngine,
  deletedCount,
  loading,
  error,
  cosmicTheme = 'violet',
  maxShortcuts = 8,
  hasVipFlair = false,
  hasRoulette = false,
  onSelectSection,
  onChangeSearchEngine,
  onSubmitWebSearch,
  onOpenGame,
  onToggleBookmark,
  onOpenAddModal,
  onDeleteItem,
  onRestoreDefaults,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [appsMenuOpen, setAppsMenuOpen] = useState(false);
  const appsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedCategory('All');
    setAppsMenuOpen(false);
  }, [activeSection]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (appsMenuRef.current && !appsMenuRef.current.contains(e.target as Node)) {
        setAppsMenuOpen(false);
      }
    };
    if (appsMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [appsMenuOpen]);

  const sectionItems = useMemo(() => {
    if (activeSection === 'Home') return [];
    return items.filter((item) => (item.section || 'Games') === activeSection);
  }, [items, activeSection]);

  const categories = useMemo(() => {
    const base = ['All'];
    const set = new Set<string>();
    sectionItems.forEach((g) => set.add(g.category));
    return [...base, ...Array.from(set)];
  }, [sectionItems]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sectionItems.filter((g) => {
      const matchesCat = selectedCategory === 'All' || g.category === selectedCategory;
      const matchesQuery =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [sectionItems, query, selectedCategory]);

  const quickShortcuts = useMemo(() => {
    const fallbackIds =
      maxShortcuts > 8
        ? items.filter((it) => it.section !== 'Movies' && it.section !== 'Anime').map((it) => it.id)
        : [];
    const orderedIds = Array.from(
      new Set([
        ...(maxShortcuts > 8 ? bookmarkedIds : []),
        ...recentIds,
        ...DEFAULT_PINNED_IDS,
        ...fallbackIds,
      ])
    );
    const resolved: GameEntry[] = [];
    for (const id of orderedIds) {
      const found = items.find((it) => it.id === id && it.section !== 'Movies' && it.section !== 'Anime');
      if (found) resolved.push(found);
      if (resolved.length >= maxShortcuts) break;
    }
    return resolved;
  }, [items, recentIds, bookmarkedIds, maxShortcuts]);

  const handleSurpriseGame = () => {
    const gamesOnly = items.filter((i) => (i.section || 'Games') === 'Games');
    if (gamesOnly.length > 0) {
      const pick = gamesOnly[Math.floor(Math.random() * gamesOnly.length)];
      onOpenGame(pick, false);
    } else {
      onSelectSection('Games');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    onSubmitWebSearch(q, searchEngine);
  };

  const handleFeelingLucky = () => {
    const q = query.trim().toLowerCase();
    if (q) {
      const match = items.find(
        (item) =>
          item.section !== 'Anime' &&
          (item.title.toLowerCase().includes(q) || item.category.toLowerCase().includes(q))
      );
      if (match) {
        onOpenGame(match, false);
        return;
      }
      onSubmitWebSearch(query.trim(), searchEngine);
      return;
    }
    const playable = items.filter((i) => i.section !== 'Movies' && i.section !== 'Anime');
    if (playable.length > 0) {
      const randomItem = playable[Math.floor(Math.random() * playable.length)];
      onOpenGame(randomItem, false);
    } else {
      onSelectSection('Games');
    }
  };

  if (activeSection === 'Home') {
    return (
      <div className="relative flex h-full flex-col overflow-hidden text-[#1E1033] dark:text-[#F3E8FF]">
        <LivelyBackground theme={cosmicTheme} />

        {/* Clean Top-Right Google-style Header Links + 9-Dot Launcher */}
        <header className="relative z-20 flex items-center justify-end gap-5 px-6 py-3.5 text-[13px] font-medium">
          {hasVipFlair && (
            <span className="mr-auto inline-flex items-center gap-1.5 rounded-full border border-cyan-400/50 bg-cyan-500/15 px-3 py-1 text-[11px] font-bold tracking-wider text-cyan-700 uppercase shadow-xs backdrop-blur-md dark:border-cyan-400/40 dark:bg-cyan-400/15 dark:text-cyan-300">
              <Sparkles className="h-3 w-3" />
              SPECIAL ACCESS
            </span>
          )}
          <button
            type="button"
            onClick={() => onSelectSection('Games')}
            className="whitespace-nowrap shrink-0 text-[#2E1065]/90 hover:underline dark:text-[#E9D5FF]"
          >
            Games
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('Apps')}
            className="whitespace-nowrap shrink-0 text-[#2E1065]/90 hover:underline dark:text-[#E9D5FF]"
          >
            Apps
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('Movies')}
            className="whitespace-nowrap shrink-0 text-[#2E1065]/90 hover:underline dark:text-[#E9D5FF]"
          >
            Movies
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('AI')}
            className="whitespace-nowrap shrink-0 text-[#2E1065]/90 hover:underline dark:text-[#E9D5FF]"
          >
            AI
          </button>

          <div ref={appsMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setAppsMenuOpen((v) => !v)}
              aria-label="Noventra launcher menu"
              aria-expanded={appsMenuOpen}
              title="Noventra sections"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#2E1065] transition-colors hover:bg-black/8 dark:text-[#F3E8FF] dark:hover:bg-white/12"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                <circle cx="5" cy="5" r="2" />
                <circle cx="12" cy="5" r="2" />
                <circle cx="19" cy="5" r="2" />
                <circle cx="5" cy="12" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="19" cy="12" r="2" />
                <circle cx="5" cy="19" r="2" />
                <circle cx="12" cy="19" r="2" />
                <circle cx="19" cy="19" r="2" />
              </svg>
            </button>

            {appsMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-[276px] rounded-2xl border border-[#DDD6FE] bg-white/95 p-3 shadow-2xl backdrop-blur-xl dark:border-[#3E2A6E] dark:bg-[#1B1230]/95"
              >
                <div className="grid grid-cols-3 gap-1.5">
                  {MENU_SECTIONS.map((sec) => {
                    const isSoon = sec === 'Anime';
                    return (
                      <button
                        key={sec}
                        type="button"
                        role="menuitem"
                        disabled={isSoon}
                        aria-disabled={isSoon}
                        onClick={() => {
                          if (isSoon) return;
                          setAppsMenuOpen(false);
                          onSelectSection(sec);
                        }}
                        className={`relative flex flex-col items-center gap-1.5 rounded-xl p-3 text-xs font-medium transition-colors ${
                          isSoon
                            ? 'cursor-not-allowed text-[#2E1065]/45 opacity-55 dark:text-[#F3E8FF]/45'
                            : 'text-[#2E1065] hover:bg-[#F3E8FF] dark:text-[#F3E8FF] dark:hover:bg-[#2E1D50]'
                        }`}
                      >
                        {isSoon && (
                          <span className="absolute top-1.5 right-1.5 text-[8px] font-bold tracking-wider text-[#7C3AED] uppercase dark:text-[#C084FC]">
                            SOON
                          </span>
                        )}
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3E8FF] text-[#6D28D9] dark:bg-[#2E1D50] dark:text-[#D8B4FE]">
                          <SectionLogo section={sec} className="h-5 w-5" />
                        </span>
                        <span>{sec}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAppsMenuOpen(false);
                      onOpenAddModal();
                    }}
                    className="flex flex-col items-center gap-1.5 rounded-xl p-3 text-xs font-medium text-[#2E1065] transition-colors hover:bg-[#F3E8FF] dark:text-[#F3E8FF] dark:hover:bg-[#2E1D50]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C3AED] text-white">
                      <Plus className="h-5 w-5" />
                    </span>
                    <span>Add</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Centered Chrome-style Start Screen */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 pb-14">
          <div className="w-full max-w-[640px] text-center">
            <div className="mb-7 flex items-center justify-center gap-3.5">
              <NoventraLogo className="h-14 w-14 rounded-2xl shadow-lg" />
              <h1 className="font-display text-5xl font-bold tracking-tight text-[#2E1065] dark:text-white sm:text-[60px]">
                Noventra
              </h1>
            </div>

            <form onSubmit={handleSearchSubmit} className="w-full">
              <div className="flex h-[50px] items-center gap-2 rounded-full border border-[#D8B4FE] bg-white/95 px-4 shadow-[0_6px_24px_rgba(88,28,135,0.14)] backdrop-blur-md transition-shadow focus-within:border-[#7C3AED] focus-within:ring-2 focus-within:ring-[#7C3AED]/25 dark:border-[#412B72] dark:bg-[#1B1230]/95 dark:shadow-[0_8px_28px_rgba(0,0,0,0.45)]">
                <Search
                  className="h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#C084FC]"
                  aria-hidden="true"
                />

                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${searchEngine === 'google' ? 'Google' : 'DuckDuckGo'} or type any website URL...`}
                  aria-label="Search the web"
                  className="h-full w-full min-w-0 bg-transparent text-[15px] text-[#1E1033] outline-none placeholder:text-[#6B5B8A] dark:text-white dark:placeholder:text-[#A78BFA]"
                />

                <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#F3E8FF] p-1 dark:bg-[#120B21]">
                  <button
                    type="button"
                    onClick={() => onChangeSearchEngine('google')}
                    title="Use Google"
                    aria-label="Use Google"
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      searchEngine === 'google'
                        ? 'bg-[#7C3AED] text-white shadow-xs'
                        : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                    }`}
                  >
                    <SearchEngineLogo engine="google" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSearchEngine('duckduckgo')}
                    title="Use DuckDuckGo"
                    aria-label="Use DuckDuckGo"
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      searchEngine === 'duckduckgo'
                        ? 'bg-[#7C3AED] text-white shadow-xs'
                        : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                    }`}
                  >
                    <SearchEngineLogo engine="duckduckgo" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="submit"
                  className="rounded-lg border border-[#DDD6FE] bg-white/90 px-5 py-2 text-[13px] font-medium text-[#2E1065] shadow-xs transition-colors hover:border-[#C4B5FD] hover:bg-white dark:border-[#3B2663] dark:bg-[#23193D]/95 dark:text-[#F3E8FF] dark:hover:border-[#6D28D9] dark:hover:bg-[#2D1F4E]"
                >
                  {searchEngine === 'google' ? 'Google Search' : 'DuckDuckGo Search'}
                </button>
                <button
                  type="button"
                  onClick={handleFeelingLucky}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6FE] bg-white/90 px-5 py-2 text-[13px] font-medium text-[#2E1065] shadow-xs transition-colors hover:border-[#C4B5FD] hover:bg-white dark:border-[#3B2663] dark:bg-[#23193D]/95 dark:text-[#F3E8FF] dark:hover:border-[#6D28D9] dark:hover:bg-[#2D1F4E]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
                  I&apos;m Feeling Lucky
                </button>
                {hasRoulette && (
                  <button
                    type="button"
                    onClick={handleSurpriseGame}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-4 py-2 text-[13px] font-semibold text-cyan-800 shadow-xs backdrop-blur-sm transition-colors hover:bg-cyan-500/25 dark:border-cyan-400/40 dark:bg-cyan-400/15 dark:text-cyan-200 dark:hover:bg-cyan-400/25"
                  >
                    <Dices className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                    Spin a Game
                  </button>
                )}
              </div>
            </form>

            {/* Chrome-style Quick Shortcuts Dock with Real Logos */}
            {quickShortcuts.length > 0 && (
              <div className="mt-9 grid grid-cols-4 gap-3 sm:grid-cols-8">
                {quickShortcuts.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenGame(item, false)}
                    className="group flex flex-col items-center gap-2 rounded-xl p-2 transition-colors hover:bg-white/65 dark:hover:bg-[#23193D]/80"
                    title={item.title}
                  >
                    <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-[#DDD6FE] bg-white shadow-sm transition-transform duration-150 group-hover:-translate-y-0.5 dark:border-[#3E2A6E] dark:bg-[#19112C]">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span
                          className="flex h-full w-full items-center justify-center text-sm font-bold text-white"
                          style={{ backgroundColor: item.accentColor || '#7C3AED' }}
                        >
                          {item.title.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </span>
                    <span className="w-full truncate text-[11px] font-medium text-[#2E1065] dark:text-[#E9D5FF]">
                      {item.title}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const primaryActionLabel = activeSection === 'Games' ? 'Play' : 'Open';

  return (
    <div className="relative h-full overflow-hidden text-[#1E1033] dark:text-[#F3E8FF]">
      <LivelyBackground theme={cosmicTheme} />

      <div className="relative z-10 h-full overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-[1280px]">
          {/* Compact Workspace Section Header */}
          <section className="flex flex-col gap-4 border-b border-[#DDD6FE] pb-5 dark:border-[#2F214F] lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED] text-white shadow-sm">
                <SectionLogo section={activeSection} className="h-6 w-6" />
              </span>
              <div>
                <div className="flex items-baseline gap-2.5">
                  <h1 className="font-display text-2xl font-bold tracking-tight text-[#2E1065] dark:text-white sm:text-[28px]">
                    {activeSection}
                  </h1>
                  <span className="text-xs font-medium text-[#5B4B7A] tabular-nums dark:text-[#C4B5FD]">
                    {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <p className="text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
                  Click any card to launch directly inside Noventra
                </p>
              </div>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex w-full items-center gap-2 lg:max-w-[520px]">
              <div className="flex flex-1 items-center rounded-xl border border-[#DDD6FE] bg-white/95 p-1 shadow-xs focus-within:border-[#7C3AED] focus-within:ring-2 focus-within:ring-[#7C3AED]/20 dark:border-[#3E2A6E] dark:bg-[#1A122E]/95">
                <div className="flex shrink-0 items-center gap-0.5 rounded-lg bg-[#F3E8FF] p-0.5 dark:bg-[#120B21]">
                  <button
                    type="button"
                    onClick={() => onChangeSearchEngine('google')}
                    title="Search with Google"
                    aria-label="Search with Google"
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                      searchEngine === 'google'
                        ? 'bg-[#7C3AED] text-white shadow-xs'
                        : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                    }`}
                  >
                    <SearchEngineLogo engine="google" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSearchEngine('duckduckgo')}
                    title="Search with DuckDuckGo"
                    aria-label="Search with DuckDuckGo"
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                      searchEngine === 'duckduckgo'
                        ? 'bg-[#7C3AED] text-white shadow-xs'
                        : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                    }`}
                  >
                    <SearchEngineLogo engine="duckduckgo" className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="relative flex min-w-0 flex-1 items-center">
                  <Search
                    className="pointer-events-none ml-2.5 h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#C084FC]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Filter ${activeSection} or search web...`}
                    aria-label={`Filter ${activeSection} or search web`}
                    className="h-8 w-full bg-transparent px-2.5 text-sm text-[#1E1033] outline-none placeholder:text-[#6B5B8A] dark:text-white dark:placeholder:text-[#A78BFA]"
                  />
                </div>

                <button
                  type="submit"
                  className="shrink-0 whitespace-nowrap rounded-lg bg-[#7C3AED] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
                >
                  Search
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenAddModal}
                aria-label="Add by Link or HTML"
                title="Add by Link or HTML"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DDD6FE] bg-white/95 px-3.5 text-xs font-semibold text-[#4C1D95] transition-colors hover:bg-white dark:border-[#3E2A6E] dark:bg-[#1A122E]/95 dark:text-[#F3E8FF] dark:hover:bg-[#281B45]"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>
          </section>

          {/* Segmented Category Filter Bar */}
          <section className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white/75 p-1 backdrop-blur-sm dark:bg-[#19112C]/85">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#7C3AED] text-white shadow-xs'
                        : 'text-[#4C3D6E] hover:bg-[#F3E8FF] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:bg-[#2B1B4A] dark:hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {deletedCount > 0 && (
              <button
                type="button"
                onClick={onRestoreDefaults}
                className="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium text-[#6D28D9] hover:bg-white/80 dark:text-[#C4B5FD] dark:hover:bg-[#261842]"
              >
                Restore removed ({deletedCount})
              </button>
            )}
          </section>

          {/* Catalog Grid */}
          {loading ? (
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 animate-pulse rounded-xl border border-[#DDD6FE] bg-white/60 dark:border-[#2F214F] dark:bg-[#19112C]/70"
                />
              ))}
            </div>
          ) : error ? (
            <div className="mt-8 rounded-xl border border-[#F6AEA9] bg-[#FCE8E6] p-6 text-center text-sm text-[#C5221F] dark:border-[#8C1D18] dark:bg-[#3B1715] dark:text-[#F6AEA9]">
              {error}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="mt-8 rounded-xl border border-[#DDD6FE] bg-white/90 p-10 text-center backdrop-blur-sm dark:border-[#2F214F] dark:bg-[#19112C]/90">
              <p className="text-sm font-semibold">No matching items in {activeSection}</p>
              <p className="mt-1 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
                Press Search above to open “{query}” results in Noventra Web.
              </p>
            </div>
          ) : (
            <section className="mt-5 grid grid-cols-1 gap-4 pb-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredItems.map((game) => {
                const isBookmarked = bookmarkedIds.includes(game.id);
                return (
                  <article
                    key={game.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#E4DDF8] bg-white/95 shadow-xs backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[#8B5CF6] hover:shadow-md dark:border-[#2F214F] dark:bg-[#19112C]/95 dark:hover:border-[#A855F7]"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenGame(game, false)}
                      className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#EDE9FE] text-left dark:border-[#2A1D47]"
                    >
                      <GameArtwork
                        iconType={game.iconType}
                        accentColor={game.accentColor}
                        title={game.title}
                        variant="card"
                        thumbnailUrl={game.thumbnailUrl}
                      />
                    </button>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenGame(game, false)}
                          className="truncate text-left text-[15px] font-semibold text-[#1E1033] hover:text-[#7C3AED] dark:text-white dark:hover:text-[#C084FC]"
                        >
                          {game.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleBookmark(game.id)}
                          aria-label={
                            isBookmarked
                              ? `Remove ${game.title} bookmark`
                              : `Bookmark ${game.title}`
                          }
                          className="shrink-0 rounded-md p-1 text-[#6B5B8A] hover:bg-[#F3E8FF] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50]"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              isBookmarked
                                ? 'fill-[#7C3AED] text-[#7C3AED] dark:fill-[#C084FC] dark:text-[#C084FC]'
                                : ''
                            }`}
                          />
                        </button>
                      </div>

                      <p className="mt-1 text-xs text-[#6B5B8A] dark:text-[#A78BFA]">
                        <span>{game.section || 'Games'}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{game.category}</span>
                      </p>

                      <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-[#4C3D6E] dark:text-[#DDD6FE]">
                        {game.description}
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F3E8FF] pt-3 dark:border-[#281B45]">
                        <button
                          type="button"
                          onClick={() => onOpenGame(game, false)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
                        >
                          {activeSection === 'Games' ? (
                            <Play className="h-3 w-3 fill-current" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          )}
                          {primaryActionLabel}
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenGame(game, true)}
                            title={`Open ${game.title} in new Noventra tab`}
                            aria-label={`Open ${game.title} in new Noventra tab`}
                            className="rounded-md p-1.5 text-[#6B5B8A] hover:bg-[#F3E8FF] hover:text-[#2E1065] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50] dark:hover:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(game.id)}
                            title={`Remove ${game.title}`}
                            aria-label={`Remove ${game.title}`}
                            className="rounded-md p-1.5 text-[#DC2626] hover:bg-[#FEE2E2] dark:text-[#FCA5A5] dark:hover:bg-[#5C1B18]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
