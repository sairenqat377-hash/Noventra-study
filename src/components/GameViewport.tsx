import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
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
  proxyTicket?: string | null;
  cinemaDimmer?: boolean;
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
  proxyTicket = null,
  cinemaDimmer = false,
  onReload,
  onToggleFullscreen,
  onOpenAddModal,
  onOpenWebUrl,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [forceLoadShell, setForceLoadShell] = useState(false);
  const [frameOverride, setFrameOverride] = useState<'auto' | 'proxy' | 'direct'>('auto');

  useEffect(() => {
    setForceLoadShell(false);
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

  const { src: resolvedSrc, viaProxy } = useMemo(
    () =>
      resolveItemFrameSrc(
        game,
        unblockerSettings,
        backendAvailable,
        frameOverride === 'auto' ? undefined : frameOverride
      ),
    [game, unblockerSettings, backendAvailable, frameOverride, proxyTicket]
  );

  const canProxy =
    backendAvailable || Boolean(unblockerSettings.customGateway.trim());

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
                onClick={() => setFrameOverride('proxy')}
                title="Load through Noventra Unblocker Extension"
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  viaProxy
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                Unblocked
              </button>
              <button
                type="button"
                onClick={() => setFrameOverride('direct')}
                title="Load direct frame without proxy"
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  !viaProxy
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

      <div
        className={`relative flex-1 overflow-hidden transition-all duration-300 ${
          cinemaDimmer ? 'bg-black p-3 sm:p-5' : ''
        }`}
      >
        {isEmptySitesShell ? (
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
            className={`h-full w-full overflow-auto border-0 bg-white dark:bg-[#130C21] ${
              cinemaDimmer ? 'rounded-xl shadow-[0_0_50px_rgba(6,182,212,0.22)] ring-1 ring-white/15' : ''
            }`}
            allow="fullscreen; autoplay; pointer-lock; gamepad; clipboard-read; clipboard-write"
          />
        )}
      </div>
    </div>
  );
};
