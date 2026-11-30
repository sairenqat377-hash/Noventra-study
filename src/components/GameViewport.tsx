import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, Maximize2, Minimize2, Plus, RotateCw } from 'lucide-react';
import { GameEntry } from '../types/game';
import { GameArtwork } from './GameArtwork';

interface GameViewportProps {
  game: GameEntry;
  reloadKey: number;
  isFullscreen: boolean;
  onReload: () => void;
  onToggleFullscreen: () => void;
  onOpenAddModal: () => void;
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
  onReload,
  onToggleFullscreen,
  onOpenAddModal,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [forceLoadShell, setForceLoadShell] = useState(false);
  const [forceDirectFrame, setForceDirectFrame] = useState(false);

  useEffect(() => {
    setForceLoadShell(false);
    setForceDirectFrame(false);
  }, [game.id]);

  const focusIframe = () => {
    try {
      iframeRef.current?.focus();
    } catch {
      // Ignore cross-origin focus restrictions
    }
  };

  const isHtmlGame = Boolean(game.htmlContent);
  const isEmptySitesShell = !isHtmlGame && isGoogleSitesShellUrl(game.iframeUrl) && !forceLoadShell;
  const showExternalLauncher = !isHtmlGame && Boolean(game.externalLaunch) && !forceDirectFrame;

  return (
    <div className="flex h-full w-full flex-col bg-[#F5F0FF] dark:bg-[#130C21]">
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#DDD6FE] bg-white px-4 py-2 text-xs dark:border-[#3B2663] dark:bg-[#1E1433]">
        <div className="flex min-w-0 items-center gap-2 text-[#5B4B7A] dark:text-[#C4B5FD]">
          <span className="truncate font-semibold text-[#1E1033] dark:text-[#F3E8FF]">
            {game.title}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{game.section || 'Games'}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{game.category}</span>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span className="hidden truncate sm:inline">{game.controls}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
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
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden">
        {showExternalLauncher ? (
          <div className="flex h-full w-full items-center justify-center overflow-y-auto p-6">
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#DDD6FE] bg-white text-[#1E1033] shadow-xl dark:border-[#4C2E82] dark:bg-[#1E1433] dark:text-[#F3E8FF]">
              <div className="aspect-[16/9] w-full overflow-hidden border-b border-[#EDE9FE] dark:border-[#34245C]">
                <GameArtwork
                  iconType={game.iconType}
                  accentColor={game.accentColor}
                  title={game.title}
                  variant="card"
                  thumbnailUrl={game.thumbnailUrl}
                />
              </div>
              <div className="p-6">
                <h2 className="text-lg font-bold">{game.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5B4B7A] dark:text-[#C4B5FD]">
                  {game.description}
                </p>
                <p className="mt-3 rounded-xl bg-[#FAF5FF] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#5B4B7A] dark:bg-[#130C21] dark:text-[#C4B5FD]">
                  {game.title} blocks embedding inside frames for account security. Launch it directly in a browser tab below.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setForceDirectFrame(true)}
                    className="rounded-full border border-[#DDD6FE] px-4 py-2 text-xs font-medium text-[#5B4B7A] hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50]"
                  >
                    Try Embedded Frame
                  </button>
                  <a
                    href={game.iframeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#7C3AED] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6D28D9]"
                  >
                    Open {game.title}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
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
                    <code className="rounded bg-[#F3E8FF] px-1 py-0.5 dark:bg-[#2E1D50]">atari-embeds.googleusercontent.com</code> do not contain a game by themselves — Google Sites injects the game into an inner frame called{' '}
                    <code className="rounded bg-[#F3E8FF] px-1 py-0.5 dark:bg-[#2E1D50]">#userHtmlFrame</code> at runtime.
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2 rounded-xl bg-[#FAF5FF] p-4 text-xs text-[#4C3D6E] dark:bg-[#130C21] dark:text-[#DDD6FE]">
                <p className="font-semibold text-[#2E1065] dark:text-white">
                  How to add the actual game to Noventra:
                </p>
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>
                    On the original Google Site, right-click the game and click <strong>Inspect</strong>, then expand inside <code className="rounded bg-white/80 px-1 dark:bg-[#23193D]">#innerFrame</code> → <code className="rounded bg-white/80 px-1 dark:bg-[#23193D]">#userHtmlFrame</code>.
                  </li>
                  <li>
                    If there is another <code className="rounded bg-white/80 px-1 dark:bg-[#23193D]">&lt;iframe src=&quot;...&quot;&gt;</code> inside it, copy that <strong>inner URL</strong> and add it via <strong>+ → By Link</strong>.
                  </li>
                  <li>
                    Otherwise, right-click the <code className="rounded bg-white/80 px-1 dark:bg-[#23193D]">&lt;html&gt;</code> inside <code className="rounded bg-white/80 px-1 dark:bg-[#23193D]">#userHtmlFrame</code> → <strong>Copy → Copy outerHTML</strong> and paste it via <strong>+ → By HTML</strong>.
                  </li>
                </ol>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setForceLoadShell(true)}
                  className="rounded-full border border-[#DDD6FE] px-4 py-2 text-xs font-medium text-[#5B4B7A] hover:bg-[#F3E8FF] dark:border-[#4C2E82] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50]"
                >
                  Load Raw Frame Anyway
                </button>
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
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
            key={`${game.id}-${reloadKey}`}
            src={game.iframeUrl}
            title={game.title}
            sandbox={game.sandbox}
            allowFullScreen
            onLoad={focusIframe}
            className="h-full w-full overflow-auto border-0 bg-white dark:bg-[#130C21]"
            allow="fullscreen; autoplay; pointer-lock; gamepad"
          />
        )}
      </div>
    </div>
  );
};
