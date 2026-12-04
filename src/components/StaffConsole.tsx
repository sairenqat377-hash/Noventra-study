import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  Film,
  Gamepad2,
  Globe,
  Layers,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Tv,
} from 'lucide-react';
import { AuthUser } from '../types/auth';
import { GameEntry, NavSection, UnblockerSettings } from '../types/game';
import { GameArtwork } from './GameArtwork';

interface StaffConsoleProps {
  currentUser: AuthUser;
  items: GameEntry[];
  backendAvailable: boolean;
  unblockerSettings: UnblockerSettings;
  onOpenItem: (item: GameEntry, openInNewTab?: boolean) => void;
  onOpenWebUrl: (url: string, openInNewTab?: boolean) => void;
  onSelectSection: (section: NavSection) => void;
}

type SectionFilter = 'All' | 'Games' | 'Apps' | 'Movies' | 'AI';

export const StaffConsole: React.FC<StaffConsoleProps> = ({
  currentUser,
  items,
  backendAvailable,
  unblockerSettings,
  onOpenItem,
  onOpenWebUrl,
  onSelectSection,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('All');
  const [testUrlInput, setTestUrlInput] = useState('');

  const counts = useMemo(() => {
    let games = 0;
    let apps = 0;
    let movies = 0;
    let ai = 0;
    let proxied = 0;

    for (const item of items) {
      const sec = item.section || 'Games';
      if (sec === 'Games') games++;
      else if (sec === 'Apps') apps++;
      else if (sec === 'Movies') movies++;
      else if (sec === 'AI') ai++;
      if (item.useProxy) proxied++;
    }

    return { total: items.length, games, apps, movies, ai, proxied };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const sec = item.section || 'Games';
      const matchesSection = sectionFilter === 'All' || sec === sectionFilter;
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      return matchesSection && matchesQuery;
    });
  }, [items, searchQuery, sectionFilter]);

  const handleLaunchTestUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = testUrlInput.trim();
    if (!raw) return;
    const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    onOpenWebUrl(target, false);
    setTestUrlInput('');
  };

  return (
    <div className="h-full overflow-y-auto bg-[#FAF5FF] px-6 py-7 text-[#1E1033] dark:bg-[#140D24] dark:text-[#F3E8FF]">
      <div className="mx-auto max-w-[1200px]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9D5FF] pb-5 dark:border-[#2C1E4A]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#2E1065] dark:text-white">
                Admin Operations Hub
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-red-600 ring-1 ring-red-500/30 dark:bg-red-950/60 dark:text-red-400">
                <ShieldCheck className="h-3 w-3" />
                ADMIN
              </span>
            </div>
            <p className="mt-1 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
              Signed in as <span className="font-semibold">{currentUser.username}</span> · Catalog launcher, link testing, and Unblocker operations (account &amp; user controls are restricted to OWNER).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['Games', 'Apps', 'Movies', 'AI'] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onSelectSection(sec)}
                className="rounded-lg border border-[#DDD6FE] bg-white px-3 py-1.5 text-xs font-semibold text-[#4C1D95] transition-colors hover:bg-[#F3E8FF] dark:border-[#3A2863] dark:bg-[#1E1433] dark:text-[#E9D5FF] dark:hover:bg-[#2A1D47]"
              >
                {sec}
              </button>
            ))}
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Catalog', value: counts.total, icon: Layers },
            { label: 'Games', value: counts.games, icon: Gamepad2 },
            { label: 'Apps', value: counts.apps, icon: Tv },
            { label: 'Movies', value: counts.movies, icon: Film },
            { label: 'AI Tools', value: counts.ai, icon: Sparkles },
            { label: 'Unblocker Ready', value: counts.proxied, icon: Globe },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-xl border border-[#DDD6FE] bg-white px-4 py-3 dark:border-[#34245C] dark:bg-[#1E1433]"
              >
                <div className="flex items-center justify-between text-[11px] font-medium text-[#5B4B7A] dark:text-[#C4B5FD]">
                  <span>{stat.label}</span>
                  <Icon className="h-3.5 w-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-[#2E1065] tabular-nums dark:text-white">
                  {stat.value}
                </div>
              </div>
            );
          })}
        </div>

        {/* Proxy Quick-Test & Routing Overview */}
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-[#DDD6FE] bg-white p-4 dark:border-[#34245C] dark:bg-[#1E1433]">
            <div className="text-xs font-bold text-[#2E1065] dark:text-white">
              Unblocker Routing Overview
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#5B4B7A] dark:text-[#C4B5FD]">
              Cloud Proxy:{' '}
              <span className="font-semibold text-[#1E1033] dark:text-white">
                {backendAvailable ? 'Connected' : 'Standby / Direct'}
              </span>
              {' · '}Mode:{' '}
              <span className="font-semibold uppercase text-[#7C3AED] dark:text-[#C084FC]">
                {unblockerSettings.enabled ? unblockerSettings.mode : 'direct'}
              </span>
            </p>
            <p className="mt-2 text-[11px] text-[#6B5B8A] dark:text-[#A78BFA]">
              User moderation, suspensions, bans, password resets, and role edits are strictly reserved for the OWNER role.
            </p>
          </div>

          <form
            onSubmit={handleLaunchTestUrl}
            className="flex flex-col justify-between rounded-xl border border-[#DDD6FE] bg-white p-4 lg:col-span-2 dark:border-[#34245C] dark:bg-[#1E1433]"
          >
            <div>
              <label
                htmlFor="staff-url-tester"
                className="text-xs font-bold text-[#2E1065] dark:text-white"
              >
                Quick Web Link Tester
              </label>
              <p className="mt-0.5 text-[11px] text-[#5B4B7A] dark:text-[#C4B5FD]">
                Open any website inside Noventra Web to verify proxy compatibility and playback.
              </p>
            </div>
            <div className="mt-3 flex gap-2">
              <input
                id="staff-url-tester"
                type="text"
                value={testUrlInput}
                onChange={(e) => setTestUrlInput(e.target.value)}
                placeholder="https://example.com"
                className="h-9.5 min-w-0 flex-1 rounded-lg border border-[#DDD6FE] bg-[#FAF5FF] px-3 text-xs outline-none focus:border-[#7C3AED] dark:border-[#3E2A6E] dark:bg-[#120B21] dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex h-9.5 shrink-0 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
              >
                Launch
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>

        {/* Catalog Filter & Launcher */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] max-w-md flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7C3AED] dark:text-[#C084FC]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search games, apps, movies, or AI tools..."
              aria-label="Search catalog items"
              className="h-9.5 w-full rounded-lg border border-[#DDD6FE] bg-white pr-3 pl-9 text-xs text-[#1E1033] outline-none focus:border-[#7C3AED] dark:border-[#34245C] dark:bg-[#1E1433] dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EDE9FE] p-1 dark:bg-[#1E1433]">
            {(['All', 'Games', 'Apps', 'Movies', 'AI'] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setSectionFilter(sec)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sectionFilter === sec
                    ? 'bg-white text-[#2E1065] shadow-xs dark:bg-[#6D28D9] dark:text-white'
                    : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>
        </div>

        {/* Catalog Table */}
        <div className="mt-4 overflow-hidden rounded-xl border border-[#DDD6FE] bg-white dark:border-[#34245C] dark:bg-[#1E1433]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#EDE9FE] bg-[#FAF5FF] text-[11px] font-semibold text-[#5B4B7A] dark:border-[#2F214F] dark:bg-[#19112C] dark:text-[#C4B5FD]">
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Section</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Routing</th>
                  <th className="px-4 py-3 text-right">Launch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE9FE] dark:divide-[#2C1E4A]">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-[#5B4B7A] dark:text-[#C4B5FD]"
                    >
                      No catalog items match your search.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[#FAF5FF]/70 dark:hover:bg-[#23193D]/60"
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <GameArtwork
                            iconType={item.iconType}
                            accentColor={item.accentColor}
                            title={item.title}
                            thumbnailUrl={item.thumbnailUrl}
                            variant="favicon"
                          />
                          <div>
                            <div className="font-semibold text-[#1E1033] dark:text-white">
                              {item.title}
                            </div>
                            <div className="font-mono text-[10px] text-[#6B5B8A] dark:text-[#A78BFA]">
                              {item.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#4C1D95] dark:text-[#DDD6FE]">
                        {item.section || 'Games'}
                      </td>
                      <td className="px-4 py-2.5 text-[#5B4B7A] dark:text-[#C4B5FD]">
                        {item.category}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            item.useProxy
                              ? 'bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#2E1D50] dark:text-[#D8B4FE]'
                              : 'bg-[#F3F4F6] text-[#4B5563] dark:bg-[#251A3E] dark:text-[#C4B5FD]'
                          }`}
                        >
                          {item.useProxy ? 'Unblocked Proxy' : 'Local / Direct'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenItem(item, false)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#7C3AED] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#6D28D9]"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenItem(item, true)}
                            title={`Open ${item.title} in new tab`}
                            aria-label={`Open ${item.title} in new tab`}
                            className="rounded-md border border-[#DDD6FE] p-1 text-[#5B4B7A] hover:bg-[#F3E8FF] dark:border-[#3A2863] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
