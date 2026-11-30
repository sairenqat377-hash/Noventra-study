import React, { useEffect, useState } from 'react';
import { ExternalLink, RotateCw, Globe } from 'lucide-react';

interface WebViewportProps {
  url: string;
  reloadKey: number;
  onNavigateUrl: (nextUrl: string) => void;
  onReload: () => void;
}

export const WebViewport: React.FC<WebViewportProps> = ({
  url,
  reloadKey,
  onNavigateUrl,
  onReload,
}) => {
  const [mode, setMode] = useState<'reader' | 'direct'>('reader');

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (
        e.data &&
        typeof e.data === 'object' &&
        e.data.type === 'NOVENTRA_NAVIGATE' &&
        typeof e.data.url === 'string' &&
        (e.data.url.startsWith('http://') || e.data.url.startsWith('https://'))
      ) {
        onNavigateUrl(e.data.url);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onNavigateUrl]);

  const iframeSrc =
    mode === 'reader' ? `/api/web?url=${encodeURIComponent(url)}` : url;

  return (
    <div className="flex h-full w-full flex-col bg-[#F5F0FF] dark:bg-[#130C21]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#DDD6FE] bg-white px-4 py-2 text-xs dark:border-[#3B2663] dark:bg-[#1E1433]">
        <div className="flex min-w-0 items-center gap-2 text-[#5B4B7A] dark:text-[#C4B5FD]">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[#7C3AED] dark:text-[#C084FC]" />
          <span className="truncate font-mono text-[11px]">{url}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex items-center rounded-lg bg-[#F3E8FF] p-0.5 dark:bg-[#120B21]">
            <button
              type="button"
              onClick={() => setMode('reader')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                mode === 'reader'
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
              }`}
            >
              Noventra Web
            </button>
            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                mode === 'direct'
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
              }`}
            >
              Direct Frame
            </button>
          </div>

          <button
            type="button"
            onClick={onReload}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-[#5B4B7A] hover:bg-[#F3E8FF] dark:text-[#C4B5FD] dark:hover:bg-[#2E1D50]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Reload
          </button>

          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md bg-[#F3E8FF] px-2.5 py-1 text-xs font-semibold text-[#6D28D9] hover:bg-[#E9D5FF] dark:bg-[#2E1D50] dark:text-[#E9D5FF] dark:hover:bg-[#3B2663]"
          >
            External
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden bg-white">
        <iframe
          key={`${mode}-${url}-${reloadKey}`}
          src={iframeSrc}
          title={url}
          sandbox="allow-scripts allow-forms allow-popups"
          className="h-full w-full border-0 bg-white"
        />
      </div>
    </div>
  );
};
