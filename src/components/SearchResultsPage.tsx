import React, { useEffect, useState } from 'react';
import { ExternalLink, Search, Globe } from 'lucide-react';
import { GameEntry, SearchEngine } from '../types/game';
import { SearchEngineLogo } from './SectionLogos';
import { GameArtwork } from './GameArtwork';
import { LivelyBackground } from './LivelyBackground';
import { authFetch } from '../utils/authApi';

interface WebResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

interface InstantAnswer {
  heading: string;
  abstract: string;
  url: string;
  image: string;
}

interface SearchResultsPageProps {
  query: string;
  engine: SearchEngine;
  items: GameEntry[];
  onSearch: (query: string, engine: SearchEngine) => void;
  onChangeEngine: (engine: SearchEngine) => void;
  onOpenItem: (item: GameEntry, newTab?: boolean) => void;
  onOpenWebUrl: (url: string, newTab?: boolean) => void;
}

export const SearchResultsPage: React.FC<SearchResultsPageProps> = ({
  query,
  engine,
  items,
  onSearch,
  onChangeEngine,
  onOpenItem,
  onOpenWebUrl,
}) => {
  const [input, setInput] = useState(query);
  const [loading, setLoading] = useState(true);
  const [instant, setInstant] = useState<InstantAnswer | null>(null);
  const [results, setResults] = useState<WebResult[]>([]);
  const [externalUrl, setExternalUrl] = useState('');

  useEffect(() => {
    setInput(query);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoading(true);
      try {
        const res = await authFetch(
          `/api/search?q=${encodeURIComponent(query)}&engine=${encodeURIComponent(engine)}`
        );
        if (!res.ok) {
          throw new Error('Search requires authentication');
        }
        const data = await res.json();
        if (!cancelled) {
          setInstant(data.instant || null);
          setResults(Array.isArray(data.results) ? data.results : []);
          setExternalUrl(
            data.externalUrl ||
              (engine === 'duckduckgo'
                ? `https://duckduckgo.com/?q=${encodeURIComponent(query)}`
                : `https://www.google.com/search?q=${encodeURIComponent(query)}`)
          );
        }
      } catch {
        if (!cancelled) {
          setResults([]);
          setExternalUrl(
            engine === 'duckduckgo'
              ? `https://duckduckgo.com/?q=${encodeURIComponent(query)}`
              : `https://www.google.com/search?q=${encodeURIComponent(query)}`
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (query.trim()) run();
    return () => {
      cancelled = true;
    };
  }, [query, engine]);

  const matchingNoventra = items.filter((item) => {
    const q = query.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.section || '').toLowerCase().includes(q)
    );
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) onSearch(input.trim(), engine);
  };

  return (
    <div className="relative h-full overflow-hidden text-[#1E1033] dark:text-[#F3E8FF]">
      <LivelyBackground />

      <div className="relative z-10 h-full overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-[920px] space-y-6">
          {/* Search Header */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#DDD6FE] bg-white/95 p-3 shadow-sm backdrop-blur-md dark:border-[#3B2663] dark:bg-[#1E1433]/95"
          >
            <div className="flex items-center gap-1 rounded-full bg-[#F3E8FF] p-1 dark:bg-[#120B21]">
              <button
                type="button"
                onClick={() => onChangeEngine('google')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  engine === 'google'
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                }`}
              >
                <SearchEngineLogo engine="google" className="h-3.5 w-3.5" />
                Google
              </button>
              <button
                type="button"
                onClick={() => onChangeEngine('duckduckgo')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  engine === 'duckduckgo'
                    ? 'bg-[#7C3AED] text-white shadow-sm'
                    : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                }`}
              >
                <SearchEngineLogo engine="duckduckgo" className="h-3.5 w-3.5" />
                DuckDuckGo
              </button>
            </div>

            <div className="relative flex min-w-[200px] flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#7C3AED] dark:text-[#A78BFA]" />
              <input
                type="search"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Search the web..."
                className="h-9 w-full rounded-full border border-[#DDD6FE] bg-[#FAF5FF] pr-4 pl-9 text-sm outline-none focus:border-[#7C3AED] dark:border-[#3B2663] dark:bg-[#120B21] dark:text-white"
              />
            </div>

            <button
              type="submit"
              className="rounded-full bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
            >
              Search
            </button>

            {externalUrl && (
              <button
                type="button"
                onClick={() =>
                  onOpenWebUrl(
                    engine === 'duckduckgo'
                      ? `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`
                      : `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
                    false
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] px-3.5 py-2 text-xs font-medium text-[#5B21B6] hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:text-[#DDD6FE] dark:hover:bg-[#2B1B4A]"
              >
                <Globe className="h-3.5 w-3.5" />
                Web View
              </button>
            )}
          </form>

          {/* Noventra Local Matches */}
          {matchingNoventra.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold tracking-wide text-[#5B21B6] dark:text-[#DDD6FE]">
                In Noventra ({matchingNoventra.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {matchingNoventra.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenItem(item, false)}
                    className="flex items-center gap-3 rounded-xl border border-[#DDD6FE] bg-white/95 p-3 text-left transition-colors hover:border-[#8B5CF6] dark:border-[#3B2663] dark:bg-[#1E1433]/95 dark:hover:border-[#A855F7]"
                  >
                    <GameArtwork
                      iconType={item.iconType}
                      accentColor={item.accentColor}
                      title={item.title}
                      thumbnailUrl={item.thumbnailUrl}
                      variant="favicon"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{item.title}</div>
                      <div className="truncate text-xs text-[#6B5B8A] dark:text-[#C4B5FD]">
                        {item.section || 'Games'} · {item.category}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Instant Answer Knowledge Card */}
          {!loading && instant && (
            <section className="rounded-2xl border border-[#DDD6FE] bg-white/95 p-5 shadow-sm backdrop-blur-md dark:border-[#3B2663] dark:bg-[#1E1433]/95">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold">{instant.heading}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4C3D6E] dark:text-[#DDD6FE]">
                    {instant.abstract}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenWebUrl(instant.url, false)}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C3AED] hover:underline dark:text-[#C084FC]"
                  >
                    Open in Noventra Web <Globe className="h-3.5 w-3.5" />
                  </button>
                </div>
                {instant.image && (
                  <img
                    src={instant.image}
                    alt={instant.heading}
                    referrerPolicy="no-referrer"
                    className="h-20 w-20 shrink-0 rounded-xl object-cover"
                  />
                )}
              </div>
            </section>
          )}

          {/* Web Results */}
          <section className="space-y-3">
            <div className="flex items-center justify-between text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
              <span>
                {engine === 'google' ? 'Google' : 'DuckDuckGo'} search results for “{query}” · Click any link to open inside Noventra
              </span>
            </div>

            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 animate-pulse rounded-xl border border-[#DDD6FE] bg-white/70 dark:border-[#3B2663] dark:bg-[#1E1433]/80"
                  />
                ))}
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-2xl border border-[#DDD6FE] bg-white/95 p-6 text-center dark:border-[#3B2663] dark:bg-[#1E1433]/95">
                <p className="text-sm font-medium">No inline web snippets returned for “{query}”.</p>
                <p className="mt-1 text-xs text-[#6B5B8A] dark:text-[#C4B5FD]">
                  Open the full search page directly or open externally.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenWebUrl(
                        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
                        false
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#7C3AED] px-5 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Open in Noventra Web
                  </button>
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] px-4 py-2 text-xs font-semibold hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:hover:bg-[#2E1D50]"
                  >
                    Open on {engine === 'google' ? 'Google' : 'DuckDuckGo'}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="space-y-3 pb-8">
                {results.map((r, i) => (
                  <article
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#E9D5FF] bg-white/95 p-4 backdrop-blur-sm transition-colors hover:border-[#8B5CF6] dark:border-[#3B2663] dark:bg-[#1E1433]/95 dark:hover:border-[#A855F7]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs text-[#6B5B8A] dark:text-[#A78BFA]">
                        {r.url}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenWebUrl(r.url, false)}
                        className="mt-0.5 text-left text-base font-semibold text-[#6D28D9] hover:underline dark:text-[#C084FC]"
                      >
                        {r.title}
                      </button>
                      <p className="mt-1 text-xs leading-relaxed text-[#4C3D6E] dark:text-[#DDD6FE]">
                        {r.snippet}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenWebUrl(r.url, true)}
                      title="Open in new Noventra tab"
                      aria-label={`Open ${r.title} in new tab`}
                      className="mt-1 shrink-0 rounded-lg p-1.5 text-[#6B5B8A] hover:bg-[#F3E8FF] hover:text-[#2E1065] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50] dark:hover:text-white"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
