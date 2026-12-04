import React, { useEffect, useState } from 'react';
import { ExternalLink, RotateCw, Globe, ShieldCheck } from 'lucide-react';
import { UnblockerSettings } from '../types/game';
import { buildProxyEndpoint } from '../utils/unblocker';

interface WebViewportProps {
  url: string;
  reloadKey: number;
  unblockerSettings: UnblockerSettings;
  backendAvailable: boolean;
  proxyTicket?: string | null;
  onNavigateUrl: (nextUrl: string) => void;
  onReload: () => void;
}

export const WebViewport: React.FC<WebViewportProps> = ({
  url,
  reloadKey,
  unblockerSettings,
  backendAvailable,
  proxyTicket = null,
  onNavigateUrl,
  onReload,
}) => {
  void proxyTicket;
  const proxyUrl = buildProxyEndpoint(url, unblockerSettings, backendAvailable);
  const canUseProxy = unblockerSettings.enabled && Boolean(proxyUrl);
  const [mode, setMode] = useState<'reader' | 'direct'>(canUseProxy ? 'reader' : 'direct');

  useEffect(() => {
    setMode(canUseProxy ? 'reader' : 'direct');
  }, [canUseProxy, url]);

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

  const iframeSrc = mode === 'reader' && proxyUrl ? proxyUrl : url;

  return (
    <div className="flex h-full w-full flex-col bg-[#F5F0FF] dark:bg-[#130C21]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E4DDF8] bg-white px-4 py-2 text-xs dark:border-[#2F214F] dark:bg-[#1C1330]">
        <div className="flex min-w-0 items-center gap-2 text-[#5B4B7A] dark:text-[#C4B5FD]">
          {mode === 'reader' && proxyUrl ? (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#16A34A] dark:text-[#4ADE80]" />
          ) : (
            <Globe className="h-3.5 w-3.5 shrink-0 text-[#7C3AED] dark:text-[#C084FC]" />
          )}
          <span className="truncate font-mono text-[11px]">{url}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {proxyUrl && (
            <div className="flex items-center rounded-lg bg-[#F3E8FF] p-0.5 dark:bg-[#120B21]">
              <button
                type="button"
                onClick={() => setMode('reader')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  mode === 'reader'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#5B4B7A] hover:text-[#1E1033] dark:text-[#C4B5FD] dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                Unblocked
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
                Direct
              </button>
            </div>
          )}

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
          key={`${mode}-${iframeSrc}-${reloadKey}`}
          src={iframeSrc}
          title={url}
          sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals allow-presentation"
          className="h-full w-full border-0 bg-white"
        />
      </div>
    </div>
  );
};
