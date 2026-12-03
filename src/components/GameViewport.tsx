import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import { GameEntry, UnblockerSettings } from '../types/game';
import { GameArtwork } from './GameArtwork';
import { isRemoteHttpUrl, resolveItemFrameSrc } from '../utils/unblocker';

interface GameViewportProps {
  game: GameEntry;
  reloadKey: number;
  isFullscreen: boolean;
  unblockerSettings: UnblockerSettings;
  backendAvailable: boolean;
  onReload: () => void;
  onToggleFullscreen: () => void;
  onOpenAddModal: () => void;
  onOpenWebUrl?: (url: string) => void;
}

const isGoogleSitesShellUrl = (url?: string) =>
  Boolean(
    url &&
      ((/atari-embeds\.googleusercontent\.com/i.test(url) &&
        /inner-frame-minified\.html/i.test(url)) ||
        (/gstatic\.com\/atari\/embeds/i.test(url) &&
          /intermediate-frame-minified\.html/i.test(url)))
  );

export const GameViewport: React.FC<GameViewportProps> = ({
  game,
  reloadKey,
  isFullscreen,
  unblockerSettings,
  backendAvailable,
  onReload,
  onToggleFullscreen,
  onOpenAddModal,
  onOpenWebUrl,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [forceLoadShell, setForceLoadShell] = useState(false);
  const [forceEmbed, setForceEmbed] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [frameOverride, setFrameOverride] = useState<'auto' | 'proxy' | 'direct'>('auto');

  useEffect(() => {
    setForceLoadShell(false);
    setForceEmbed(false);
    setCopiedUrl(false);
    setFrameOverride('auto');
  }, [game.id]);

  useEffect(() => {
    if (!onOpenWebUrl) return;
    const onMessage = (e: MessageEvent) => {
      if (
        e.data &&
        typeof e.data === 'object' &&
        e.data.type === 'NOVENTRA_NAVIGATE' &&
        typeof e.data.url === 'string' &&
        (e.data.url.startsWith('http://') || e.data.url.startsWith('https://'))
      ) {
        onOpenWebUrl(e.data.url);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onOpenWebUrl]);

  const focusIframe = () => {
    try {
      iframeRef.current?.focus();
    } catch {
      // Ignore cross-origin focus restrictions
    }
  };

  const isHtmlGame = Boolean(game.htmlContent);
  const isRemote = !isHtmlGame && isRemoteHttpUrl(game.iframeUrl);
  const isEmptySitesShell = !isHtmlGame && isGoogleSitesShellUrl(game.iframeUrl) && !forceLoadShell;
  const showExternalLauncher = !isHtmlGame && isRemote && Boolean(game.externalLaunch) && !forceEmbed;

  const { src: resolvedSrc, viaProxy } = useMemo(
    () =>
      resolveItemFrameSrc(
        game,
        unblockerSettings,
        backendAvailable,
        frameOverride === 'auto' ? undefined : frameOverride
      ),
    [game, unblockerSettings, backendAvailable, frameOverride]
  );

  const canProxy =
    backendAvailable || Boolean(unblockerSettings.customGateway.trim());

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(game.iframeUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#F5F0FF] dark:bg-[#130C21]">
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#E4DDF8] bg-white px-4 py-2 text-xs dark:border-[#2F214F] dark:bg-[#1C1330]">
        <div className="flex min-w-0 items-center gap-2.5 text-[#5B4B7A] dark:text-[#C4B5FD]">
          <GameArtwork
            iconType={game.iconType}
            accentColor={game.accentColor}
            title={game.title}
            thumbnailUrl={game.thumbnailUrl}
            variant="favicon"
          />
          <span className="truncate font-semibold text-[#1E1033] dark:text-[#F3E8FF]">
            {game.title}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{game.section || 'Games'}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{game.category}</span>
          <span aria-hidden="true" className="hidden md:inline">
            ·
          </span>
          <span className="hidden truncate md:inline">{game.controls}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isRemote && canProxy && (
            <div className="flex items-center rounded-lg bg-[#F3E8FF] p-0.5 dark:bg-[#120B21]">
              <button
                type="button"
                onClick={() => {
                  setForceEmbed(true);
                  setFrameOverride('proxy');
                }}
                title="Load through Noventra Unblocker Extension"
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  !showExternalLauncher && viaProxy
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                Unblocked
              </button>
              <button
                type="button"
                onClick={() => {
                  setForceEmbed(true);
                  setFrameOverride('direct');
                }}
                title="Load direct frame without proxy"
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  !showExternalLauncher && !viaProxy
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                }`}
              >
                Direct
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onReload();
              focusIframe();
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium text-[#5B4B7A] hover:bg-[#F3E8FF] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50] dark:hover:text-white"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Restart
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#F3E8FF] px-2.5 py-1 text-xs font-semibold text-[#6D28D9] hover:bg-[#E9D5FF] dark:bg-[#7C3AED] dark:text-white dark:hover:bg-[#6D28D9]"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                Exit Fullscreen
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                Fullscreen
              </>
            )}
          </button>

          {isRemote && (
            <a
              href={game.iframeUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open ${game.title} in browser tab`}
              aria-label={`Open ${game.title} in browser tab`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#5B4B7A] hover:bg-[#F3E8FF] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50] dark:hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden">
        {showExternalLauncher ? (
          <div className="flex h-full w-full items-center justify-center overflow-y-auto p-6">
            <div className="w-full max-w-lg rounded-3xl border border-[#DDD6FE] bg-white p-7 text-[#1E1033] shadow-xl dark:border-[#4C2E82] dark:bg-[#1B1230] dark:text-[#F3E8FF]">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#DDD6FE] bg-[#120A24] shadow-md dark:border-[#3E2A6E]">
                  <GameArtwork
                    iconType={game.iconType}
                    accentColor={game.accentColor}
                    title={game.title}
                    thumbnailUrl={game.thumbnailUrl}
                    variant="card"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold tracking-wider text-[#7C3AED] uppercase dark:text-[#C084FC]">
                    {game.category} · Direct Web App
                  </div>
                  <h2 className="mt-0.5 truncate font-display text-xl font-bold">
                    {game.title}
                  </h2>
                  <p className="mt-1 truncate font-mono text-[11px] text-[#6B5B8A] dark:text-[#A78BFA]">
                    {game.iframeUrl}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-[#4C3D6E] dark:text-[#DDD6FE]">
                {game.description}
              </p>

              <div className="mt-4 rounded-xl border border-[#EDE9FE] bg-[#FAF5FF] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#5B4B7A] dark:border-[#2F214F] dark:bg-[#130C21] dark:text-[#C4B5FD]">
                {game.title} requires its official domain for login security, camera/voice chat, and SPA routing (embedded frames or URL proxies trigger 404 or &ldquo;Something went wrong&rdquo; screens). Launch directly in a dedicated tab for the full working experience.
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <a
                  href={game.iframeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#6D28D9]"
                >
                  <span>Open {game.title}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>

                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#4C1D95] hover:bg-[#F3E8FF] dark:border-[#3E2A6E] dark:bg-[#23193D] dark:text-[#E9D5FF] dark:hover:bg-[#2E1D50]"
                >
                  {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedUrl ? 'Copied' : 'Copy Link'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setForceEmbed(true);
                    setFrameOverride('direct');
                  }}
                  className="rounded-xl border border-[#DDD6FE] px-3.5 py-2.5 text-xs font-medium text-[#5B4B7A] hover:bg-[#F3E8FF] dark:border-[#3E2A6E] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50]"
                >
                  Try Frame
                </button>
              </div>
            </div>
          </div>
        ) : isEmptySitesShell ? (
          <div className="flex h-full w-full items-center justify-center overflow-y-auto p-6">
            <div className="w-full max-w-lg rounded-2xl border border-[#DDD6FE] bg-white p-6 text-[#1E1033] shadow-lg dark:border-[#4C2E82] dark:bg-[#1E1433] dark:text-[#F3E8FF]">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309] dark:bg-[#451A03] dark:text-[#FCD34D]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold">
                    This Google Sites embed link is an empty container
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5B4B7A] dark:text-[#C4B5FD]">
                    URLs ending in <code className="rounded bg-[#F3E8FF] px-1 py-0.5 dark:bg-[#2E1D50]">inner-frame-minified.html</code> on{' '}
                    <code className="rounded bg-[#F3E8FF] px-1 py-0.5 dark:bg-[#2E1D50]">atari-embeds.googleusercontent.com</code> do not contain a game by themselves.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setForceLoadShell(true)}
                  className="rounded-lg border border-[#DDD6FE] px-4 py-2 text-xs font-medium text-[#5B4B7A] hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50]"
                >
                  Load Raw Frame Anyway
                </button>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add by Link or HTML
                </button>
              </div>
            </div>
          </div>
        ) : isHtmlGame ? (
          <iframe
            ref={iframeRef}
            key={`${game.id}-${reloadKey}`}
            srcDoc={game.htmlContent}
            title={game.title}
            sandbox="allow-scripts allow-forms allow-pointer-lock allow-popups"
            allowFullScreen
            allow="fullscreen; autoplay; pointer-lock; gamepad"
            onLoad={focusIframe}
            className="h-full w-full border-0 bg-white dark:bg-[#130C21]"
          />
        ) : (
          <iframe
            ref={iframeRef}
            key={`${game.id}-${viaProxy ? 'proxy' : 'direct'}-${reloadKey}`}
            src={resolvedSrc}
            title={game.title}
            sandbox={game.sandbox}
            allowFullScreen
            onLoad={focusIframe}
            className="h-full w-full overflow-auto border-0 bg-white dark:bg-[#130C21]"
            allow="fullscreen; autoplay; pointer-lock; gamepad; clipboard-read; clipboard-write"
          />
        )}
      </div>
    </div>
  );
};
