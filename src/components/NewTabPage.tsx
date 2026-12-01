import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Plus, Star, ExternalLink, Trash2, Sparkles } from 'lucide-react';
import { GameEntry, NavSection, SearchEngine } from '../types/game';
import { GameArtwork } from './GameArtwork';
import { NoventraLogo, SearchEngineLogo, SectionLogo } from './SectionLogos';
import { LivelyBackground } from './LivelyBackground';

interface NewTabPageProps {
  items: GameEntry[];
  activeSection: NavSection;
  recentIds: string[];
  bookmarkedIds: string[];
  searchEngine: SearchEngine;
  deletedCount: number;
  loading: boolean;
  error: string | null;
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
  'Movies',
  'Apps',
  'Anime',
  'AI',
];

export const NewTabPage: React.FC<NewTabPageProps> = ({
  items,
  activeSection,
  bookmarkedIds,
  searchEngine,
  deletedCount,
  loading,
  error,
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
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      );
      if (match) {
        onOpenGame(match, false);
        return;
      }
      onSubmitWebSearch(query.trim(), searchEngine);
      return;
    }
    if (items.length > 0) {
      const randomItem = items[Math.floor(Math.random() * items.length)];
      onOpenGame(randomItem, false);
    } else {
      onSelectSection('Games');
    }
  };

  // Google-style clean Start / Home screen: all catalog items are hidden until a section is chosen
  if (activeSection === 'Home') {
    return (
      <div className="relative flex h-full flex-col overflow-hidden text-[#1E1033] dark:text-[#F3E8FF]">
        <LivelyBackground />

        {/* Top-Right Google-style Header Bar */}
        <header className="relative z-20 flex items-center justify-end gap-4 px-5 py-3.5 text-[13px] font-medium">
          <button
            type="button"
            onClick={() => onSelectSection('Games')}
            className="text-[#2E1065]/90 hover:underline dark:text-[#E9D5FF]"
          >
            Games
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('AI')}
            className="text-[#2E1065]/90 hover:underline dark:text-[#E9D5FF]"
          >
            AI
          </button>

          {/* Google 9-Dot App Launcher Menu */}
          <div ref={appsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setAppsMenuOpen((v) => !v)}
              aria-label="Noventra menu"
              aria-expanded={appsMenuOpen}
              title="Noventra menu"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#2E1065] transition-colors hover:bg-black/8 dark:text-[#F3E8FF] dark:hover:bg-white/12"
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
                className="absolute right-0 mt-2 w-[276px] rounded-3xl border border-[#DDD6FE] bg-white/95 p-3 shadow-2xl backdrop-blur-xl dark:border-[#4C2E82] dark:bg-[#1E1433]/95"
              >
                <div className="grid grid-cols-3 gap-1.5">
                  {MENU_SECTIONS.map((sec) => {
                    const isSoon = sec === 'Movies' || sec === 'Apps' || sec === 'Anime';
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
                        className={`relative flex flex-col items-center gap-1.5 rounded-2xl p-3 text-xs font-medium transition-colors ${
                          isSoon
                            ? 'cursor-not-allowed text-[#2E1065]/45 opacity-55 dark:text-[#F3E8FF]/45'
                            : 'text-[#2E1065] hover:bg-[#F3E8FF] dark:text-[#F3E8FF] dark:hover:bg-[#2E1D50]'
                        }`}
                      >
                        {isSoon && (
                          <span className="absolute top-1.5 right-1.5 text-[8px] font-extrabold tracking-wider text-[#7C3AED] uppercase dark:text-[#C084FC]">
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
                    className="flex flex-col items-center gap-1.5 rounded-2xl p-3 text-xs font-medium text-[#2E1065] transition-colors hover:bg-[#F3E8FF] dark:text-[#F3E8FF] dark:hover:bg-[#2E1D50]"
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

        {/* Centered Google-style Start Screen */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-20">
          <div className="w-full max-w-[584px] text-center">
            <div className="mb-7 flex items-center justify-center gap-3.5">
              <NoventraLogo className="h-14 w-14 rounded-2xl shadow-lg" />
              <h1 className="font-display text-5xl font-bold tracking-tight text-[#2E1065] dark:text-white sm:text-[62px]">
                Noventra
              </h1>
            </div>

            <form onSubmit={handleSearchSubmit} className="w-full">
              <div className="flex h-[48px] items-center gap-2 rounded-full border border-[#D8B4FE] bg-white/95 px-4 shadow-[0_4px_20px_rgba(88,28,135,0.14)] backdrop-blur-md transition-shadow focus-within:border-[#7C3AED] focus-within:shadow-[0_6px_26px_rgba(124,58,237,0.24)] dark:border-[#4C2E82] dark:bg-[#1E1433]/95 dark:shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
                <Search
                  className="h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#C084FC]"
                  aria-hidden="true"
                />

                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${searchEngine === 'google' ? 'Google' : 'DuckDuckGo'} or type a URL...`}
                  aria-label="Search the web"
                  className="h-full w-full min-w-0 bg-transparent text-[15px] text-[#1E1033] outline-none placeholder:text-[#6B5B8A] dark:text-white dark:placeholder:text-[#A78BFA]"
                />

                <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#F3E8FF] p-1 dark:bg-[#120B21]">
                  <button
                    type="button"
                    onClick={() => onChangeSearchEngine('google')}
                    title="Use Google"
                    aria-label="Use Google"
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition-colors ${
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
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition-colors ${
                      searchEngine === 'duckduckgo'
                        ? 'bg-[#7C3AED] text-white shadow-xs'
                        : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                    }`}
                  >
                    <SearchEngineLogo engine="duckduckgo" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="submit"
                  className="rounded-md border border-[#DDD6FE] bg-white/90 px-5 py-2.5 text-[13px] font-medium text-[#2E1065] shadow-xs transition-all hover:border-[#C4B5FD] hover:bg-white dark:border-[#3B2663] dark:bg-[#23193D]/95 dark:text-[#F3E8FF] dark:hover:border-[#6D28D9] dark:hover:bg-[#2D1F4E]"
                >
                  {searchEngine === 'google' ? 'Google Search' : 'DuckDuckGo Search'}
                </button>
                <button
                  type="button"
                  onClick={handleFeelingLucky}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6FE] bg-white/90 px-5 py-2.5 text-[13px] font-medium text-[#2E1065] shadow-xs transition-all hover:border-[#C4B5FD] hover:bg-white dark:border-[#3B2663] dark:bg-[#23193D]/95 dark:text-[#F3E8FF] dark:hover:border-[#6D28D9] dark:hover:bg-[#2D1F4E]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
                  I&apos;m Feeling Lucky
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full overflow-hidden text-[#1E1033] dark:text-[#F3E8FF]">
      <LivelyBackground />

      <div className="relative z-10 h-full overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-[1100px]">
          {/* Section Hero + Search */}
          <section className="mx-auto flex max-w-[640px] flex-col items-center text-center">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C3AED] text-white shadow-md">
                <SectionLogo section={activeSection} className="h-6 w-6" />
              </span>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#2E1065] dark:text-white sm:text-[38px]">
                {activeSection}
              </h1>
              {(activeSection === 'Movies' || activeSection === 'Apps' || activeSection === 'Anime') && (
                <span className="rounded-md border border-[#C4B5FD] bg-[#F3E8FF] px-2 py-0.5 text-[11px] font-extrabold tracking-widest text-[#6D28D9] uppercase dark:border-[#5B3D99] dark:bg-[#2E1D50] dark:text-[#E9D5FF]">
                  SOON
                </span>
              )}
            </div>

            <form onSubmit={handleSearchSubmit} className="mt-5 w-full">
              <div className="flex items-center rounded-full border border-[#D8B4FE] bg-white/95 p-1.5 shadow-[0_6px_24px_rgba(88,28,135,0.14)] backdrop-blur-md focus-within:border-[#7C3AED] focus-within:ring-2 focus-within:ring-[#7C3AED]/30 dark:border-[#4C2E82] dark:bg-[#1E1433]/95 dark:shadow-[0_8px_28px_rgba(0,0,0,0.45)]">
                <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#F3E8FF] p-1 dark:bg-[#120B21]">
                  <button
                    type="button"
                    onClick={() => onChangeSearchEngine('google')}
                    title="Search with Google"
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                      searchEngine === 'google'
                        ? 'bg-[#7C3AED] text-white shadow-sm'
                        : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                    }`}
                  >
                    <SearchEngineLogo engine="google" className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSearchEngine('duckduckgo')}
                    title="Search with DuckDuckGo"
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                      searchEngine === 'duckduckgo'
                        ? 'bg-[#7C3AED] text-white shadow-sm'
                        : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                    }`}
                  >
                    <SearchEngineLogo engine="duckduckgo" className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">DuckDuckGo</span>
                  </button>
                </div>

                <div className="relative flex min-w-0 flex-1 items-center">
                  <Search
                    className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-[#7C3AED] dark:text-[#C084FC]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Filter ${activeSection} or search ${searchEngine === 'google' ? 'Google' : 'DuckDuckGo'}...`}
                    aria-label={`Filter ${activeSection} or search web`}
                    className="h-9 w-full bg-transparent px-3 text-sm text-[#1E1033] outline-none placeholder:text-[#6B5B8A] dark:text-white dark:placeholder:text-[#B9A7DE]"
                  />
                </div>

                <button
                  type="submit"
                  className="shrink-0 rounded-full bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
                >
                  Search
                </button>
              </div>
            </form>
          </section>

          {/* Filter Bar + Add */}
          <section className="mt-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#DDD6FE] pb-4 dark:border-[#3B2663]">
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#7C3AED] text-white shadow-sm'
                        : 'bg-white/75 text-[#2E1065] hover:bg-white dark:bg-[#22163B]/85 dark:text-[#F3E8FF] dark:hover:bg-[#322056]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              {deletedCount > 0 && (
                <button
                  type="button"
                  onClick={onRestoreDefaults}
                  className="rounded-full px-3 py-1 text-xs font-medium text-[#6D28D9] hover:bg-white/80 dark:text-[#C4B5FD] dark:hover:bg-[#261842]"
                >
                  Restore ({deletedCount})
                </button>
              )}
              <span className="text-xs font-medium text-[#5B4B7A] tabular-nums dark:text-[#C4B5FD]">
                {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
              </span>
              <button
                type="button"
                onClick={onOpenAddModal}
                aria-label="Add by Link or HTML"
                title="Add by Link or HTML"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C4B5FD] bg-white/90 text-[#4C1D95] transition-colors hover:bg-white dark:border-[#5B3D99] dark:bg-[#261842] dark:text-[#F3E8FF] dark:hover:bg-[#342159]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </section>

          {/* Catalog Grid */}
          {loading ? (
            <div className="grid grid-cols-1 gap-5 pt-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 animate-pulse rounded-xl border border-[#DDD6FE] bg-white/60 dark:border-[#3B2663] dark:bg-[#1E1433]/70"
                />
              ))}
            </div>
          ) : error ? (
            <div className="mt-8 rounded-xl border border-[#F6AEA9] bg-[#FCE8E6] p-6 text-center text-sm text-[#C5221F] dark:border-[#8C1D18] dark:bg-[#3B1715] dark:text-[#F6AEA9]">
              {error}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="mt-10 rounded-2xl border border-[#DDD6FE] bg-white/85 p-10 text-center backdrop-blur-sm dark:border-[#3B2663] dark:bg-[#1E1433]/85">
              <p className="text-sm font-semibold">No matching items in {activeSection}</p>
              <p className="mt-1 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
                Press Search above to open “{query}” results in Noventra Web.
              </p>
            </div>
          ) : (
            <section className="mt-6 grid grid-cols-1 gap-5 pb-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredItems.map((game) => {
                const isBookmarked = bookmarkedIds.includes(game.id);
                const isExternal = Boolean(game.externalLaunch);
                return (
                  <article
                    key={game.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#DDD6FE] bg-white/92 shadow-sm backdrop-blur-sm transition-all duration-150 hover:border-[#8B5CF6] hover:shadow-lg dark:border-[#3B2663] dark:bg-[#1C1230]/92 dark:hover:border-[#A855F7]"
                  >
                    {isExternal ? (
                      <a
                        href={game.iframeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#EDE9FE] text-left dark:border-[#321F54]"
                      >
                        <GameArtwork
                          iconType={game.iconType}
                          accentColor={game.accentColor}
                          title={game.title}
                          variant="card"
                          thumbnailUrl={game.thumbnailUrl}
                        />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenGame(game, false)}
                        className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#EDE9FE] text-left dark:border-[#321F54]"
                      >
                        <GameArtwork
                          iconType={game.iconType}
                          accentColor={game.accentColor}
                          title={game.title}
                          variant="card"
                          thumbnailUrl={game.thumbnailUrl}
                        />
                      </button>
                    )}

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        {isExternal ? (
                          <a
                            href={game.iframeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-left text-[15px] font-semibold hover:text-[#7C3AED] dark:hover:text-[#C084FC]"
                          >
                            {game.title}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenGame(game, false)}
                            className="text-left text-[15px] font-semibold hover:text-[#7C3AED] dark:hover:text-[#C084FC]"
                          >
                            {game.title}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleBookmark(game.id)}
                          aria-label={isBookmarked ? `Remove ${game.title} bookmark` : `Bookmark ${game.title}`}
                          className="shrink-0 rounded-full p-1 text-[#6B5B8A] hover:bg-[#F3E8FF] dark:text-[#C4B5FD] dark:hover:bg-[#322056]"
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

                      <p className="mt-1 text-xs text-[#6B5B8A] dark:text-[#C4B5FD]">
                        <span>{game.section || 'Games'}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{game.category}</span>
                      </p>

                      <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-[#4C3D6E] dark:text-[#DDD6FE]">
                        {game.description}
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-2 pt-2">
                        {isExternal ? (
                          <a
                            href={game.iframeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenGame(game, false)}
                            className="rounded-full bg-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
                          >
                            Open
                          </button>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenGame(game, !isExternal)}
                            title={isExternal ? 'Open details in Noventra tab' : 'Open in new tab'}
                            aria-label={isExternal ? `Open ${game.title} details` : `Open ${game.title} in new tab`}
                            className="rounded-md p-1.5 text-[#6B5B8A] hover:bg-[#F3E8FF] hover:text-[#2E1065] dark:text-[#C4B5FD] dark:hover:bg-[#322056] dark:hover:text-white"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(game.id)}
                            title={`Delete ${game.title}`}
                            aria-label={`Delete ${game.title}`}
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
