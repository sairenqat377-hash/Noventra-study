import { GameEntry, UnblockerSettings } from '../types/game';
import { getInMemoryProxyTicket, resolveApiUrl } from './authApi';

const STORAGE_UNBLOCKER = 'noventra_unblocker_ext_v1';

export const DEFAULT_UNBLOCKER_SETTINGS: UnblockerSettings = {
  enabled: true,
  mode: 'auto',
  customGateway: '',
};

export function loadUnblockerSettings(): UnblockerSettings {
  try {
    const raw = localStorage.getItem(STORAGE_UNBLOCKER);
    if (!raw) return DEFAULT_UNBLOCKER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UnblockerSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      mode:
        parsed.mode === 'auto' || parsed.mode === 'always' || parsed.mode === 'direct'
          ? parsed.mode
          : 'auto',
      customGateway: typeof parsed.customGateway === 'string' ? parsed.customGateway : '',
    };
  } catch {
    return DEFAULT_UNBLOCKER_SETTINGS;
  }
}

export function saveUnblockerSettings(settings: UnblockerSettings): void {
  try {
    localStorage.setItem(STORAGE_UNBLOCKER, JSON.stringify(settings));
  } catch {
    // Ignore storage write errors
  }
}

export function isRemoteHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export function normalizeGatewayPrefix(customGateway: string): string | null {
  const clean = customGateway.trim();
  if (!clean) return null;
  if (!/^https?:\/\//i.test(clean)) return null;
  return clean;
}

export function buildProxyEndpoint(
  targetUrl: string,
  settings: UnblockerSettings,
  backendAvailable: boolean
): string | null {
  const custom = normalizeGatewayPrefix(settings.customGateway);
  if (custom) {
    if (custom.includes('{url}')) {
      return custom.replace('{url}', encodeURIComponent(targetUrl));
    }
    const separator = custom.includes('?') ? (custom.endsWith('=') ? '' : '&url=') : '?url=';
    return `${custom}${separator}${encodeURIComponent(targetUrl)}`;
  }
  if (backendAvailable) {
    const ticket = getInMemoryProxyTicket();
    const ptParam = ticket ? `&pt=${encodeURIComponent(ticket)}` : '';
    return resolveApiUrl(`/api/web?url=${encodeURIComponent(targetUrl)}${ptParam}`);
  }
  return null;
}

export function shouldUseProxyForItem(
  item: GameEntry,
  settings: UnblockerSettings
): boolean {
  if (!settings.enabled || settings.mode === 'direct') return false;
  if (!isRemoteHttpUrl(item.iframeUrl)) return false;
  if (settings.mode === 'always') return true;
  return Boolean(item.useProxy);
}

export function resolveItemFrameSrc(
  item: GameEntry,
  settings: UnblockerSettings,
  backendAvailable: boolean,
  overrideMode?: 'proxy' | 'direct'
): { src: string; viaProxy: boolean } {
  if (!isRemoteHttpUrl(item.iframeUrl)) {
    return { src: item.iframeUrl, viaProxy: false };
  }

  let targetUrl = item.iframeUrl;
  if (
    /^https:\/\/(?:player\.twitch\.tv|www\.twitch\.tv\/embed)\//i.test(targetUrl) &&
    typeof window !== 'undefined'
  ) {
    try {
      const parsed = new URL(targetUrl);
      const hosts = new Set<string>();
      if (window.location.hostname) hosts.add(window.location.hostname);
      const ancestors = window.location.ancestorOrigins;
      if (ancestors) {
        for (let i = 0; i < ancestors.length; i++) {
          try {
            const h = new URL(ancestors[i]).hostname;
            if (h) hosts.add(h);
          } catch {
            // Ignore malformed ancestor origins
          }
        }
      }
      if (!hosts.size) hosts.add('localhost');
      parsed.searchParams.delete('parent');
      hosts.forEach((h) => parsed.searchParams.append('parent', h));
      targetUrl = parsed.toString();
    } catch {
      // Keep original targetUrl
    }
  }

  const wantProxy =
    overrideMode === 'proxy'
      ? true
      : overrideMode === 'direct'
        ? false
        : shouldUseProxyForItem(item, settings);

  if (wantProxy) {
    const proxied = buildProxyEndpoint(targetUrl, settings, backendAvailable);
    if (proxied) {
      return { src: proxied, viaProxy: true };
    }
  }
  return { src: targetUrl, viaProxy: false };
}
