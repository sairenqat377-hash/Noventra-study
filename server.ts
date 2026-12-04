import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import zlib from 'node:zlib';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  OWNER_ROLE_ID,
  type PublicUser,
  type UserStatus,
  adminDeleteUser,
  adminResetUserPassword,
  adminUpdateUserPermissions,
  adminUpdateUserStatus,
  authenticateUser,
  changeOwnPassword,
  claimAdminAccount,
  closeAuthDb,
  createCustomRole,
  createSession,
  deleteCustomRole,
  ensureDbReady,
  getDbPersistenceInfo,
  getUserBySessionToken,
  isOwnerSetupConfigured,
  listAllRoles,
  listAllUsersForAdmin,
  mintProxyTicket,
  ownerAssignUserRole,
  registerRegularUser,
  resolveSavedProfiles,
  revokeSessionByToken,
  revokeUserSessions,
  updateRoleConfig,
  updateUserLastRoute,
  verifyProxyTicket,
} from './server/authDb.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_COOKIE_NAME = 'noventra_session';

interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
  authToken?: string;
  authViaCookie?: boolean;
  proxyTicket?: string;
}

const authRateBuckets = new Map<string, { count: number; resetAt: number }>();
const ownerSetupRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const key = ip || 'unknown';
  const existing = authRateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    authRateBuckets.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (existing.count >= 35) return false;
  existing.count += 1;
  return true;
}

function checkOwnerSetupRateLimit(ip: string): boolean {
  const now = Date.now();
  const key = ip || 'unknown';
  const existing = ownerSetupRateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    ownerSetupRateBuckets.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (existing.count >= 5) return false;
  existing.count += 1;
  return true;
}

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function extractSessionToken(req: Request): { token: string; viaCookie: boolean } | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return null;
}

function setSessionCookie(res: Response, token: string, rememberMe: boolean): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  if (rememberMe) {
    parts.push(`Max-Age=${30 * 24 * 60 * 60}`);
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function buildAllowedCorsOrigins(): Set<string> {
  const allowed = new Set<string>([
    'https://sairenqat377-hash.github.io',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);

  const rawEnvLists = [
    process.env.CORS_ORIGINS,
    process.env.CORS_ORIGIN,
    process.env.FRONTEND_URL,
    process.env.APP_URL,
  ];

  for (const rawList of rawEnvLists) {
    if (!rawList) continue;
    for (const candidate of rawList.split(',')) {
      const trimmed = candidate.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          allowed.add(parsed.origin);
        }
      } catch {
        // Ignore malformed URL entries in env configuration
      }
    }
  }

  return allowed;
}

const ALLOWED_CORS_ORIGINS = buildAllowedCorsOrigins();

function isAllowedCorsOrigin(originHeader: string, req: Request): boolean {
  try {
    const parsed = new URL(originHeader);
    if (ALLOWED_CORS_ORIGINS.has(parsed.origin)) return true;

    const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
      .toString()
      .split(',')[0]
      .trim();
    if (host && parsed.host === host) return true;
  } catch {
    return false;
  }
  return false;
}

function verifyMutationCsrf(req: Request, viaCookie: boolean): boolean {
  if (!viaCookie) return true;
  const origin = req.headers.origin;
  if (typeof origin === 'string') {
    if (!isAllowedCorsOrigin(origin, req)) {
      return false;
    }
    // Cross-origin cookie mutations require custom header + preflighted allowed Origin
    return req.headers['x-requested-with'] === 'Noventra-Client' || isSameOriginRequest(origin, req);
  }
  return req.headers['x-requested-with'] === 'Noventra-Client';
}

function isSameOriginRequest(originHeader: string, req: Request): boolean {
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  if (!host) return false;
  try {
    return new URL(originHeader).host === host;
  } catch {
    return false;
  }
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const extracted = extractSessionToken(req);
  if (!extracted) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD' && !verifyMutationCsrf(req, extracted.viaCookie)) {
    res.status(403).json({ error: 'CSRF validation failed.' });
    return;
  }

  try {
    const lookup = await getUserBySessionToken(extracted.token);
    if (!lookup) {
      clearSessionCookie(res);
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    if (lookup.statusError) {
      clearSessionCookie(res);
      res.status(403).json({ error: lookup.statusError });
      return;
    }

    req.authUser = lookup.user;
    req.authToken = extracted.token;
    req.authViaCookie = extracted.viaCookie;
    next();
  } catch (err) {
    next(err);
  }
}

function requireOwner(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== OWNER_ROLE_ID) {
    res.status(403).json({ error: 'Owner privileges required.' });
    return;
  }
  next();
}

async function requireWebOrProxyAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const extracted = extractSessionToken(req);
  if (extracted) {
    try {
      const lookup = await getUserBySessionToken(extracted.token);
      if (lookup && !lookup.statusError) {
        if (lookup.user.role !== OWNER_ROLE_ID && !lookup.user.permissions.includes('unblocker')) {
          res.status(403).json({ error: 'Unblocker permission is disabled for your account.' });
          return;
        }
        req.authUser = lookup.user;
        req.authToken = extracted.token;
        req.authViaCookie = extracted.viaCookie;
        if (typeof req.query.pt === 'string' && req.query.pt) {
          req.proxyTicket = req.query.pt;
        }
        next();
        return;
      }
    } catch (err) {
      next(err);
      return;
    }
  }

  const pt = typeof req.query.pt === 'string' ? req.query.pt : '';
  if (pt) {
    try {
      const ticketUser = await verifyProxyTicket(pt);
      if (ticketUser) {
        if (ticketUser.role !== OWNER_ROLE_ID && !ticketUser.permissions.includes('unblocker')) {
          res.status(403).json({ error: 'Unblocker permission is disabled for your account.' });
          return;
        }
        req.authUser = ticketUser;
        req.proxyTicket = pt;
        next();
        return;
      }
    } catch (err) {
      next(err);
      return;
    }
  }

  res.status(401).json({ error: 'Authentication required.' });
}

interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

function decodeHtml(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDuckDuckGoUrl(rawHref: string): string {
  try {
    if (rawHref.startsWith('//')) {
      rawHref = 'https:' + rawHref;
    }
    const parsed = new URL(rawHref, 'https://duckduckgo.com');
    const uddg = parsed.searchParams.get('uddg');
    if (uddg) return decodeURIComponent(uddg);
    return parsed.toString();
  } catch {
    return rawHref;
  }
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or private hostnames are not permitted.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Private IP addresses are not permitted.');
    }
    return parsed;
  }
  const resolved = await dns.lookup(hostname, { all: true });
  if (!resolved.length || resolved.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new Error('Host resolves to a restricted address.');
  }
  return parsed;
}

async function fetchPublicWithRedirects(
  initialUrl: string,
  options: { method?: string; headers?: Record<string, string>; body?: Buffer } = {},
  maxRedirects = 4
): Promise<{
  finalUrl: string;
  response: globalThis.Response;
}> {
  let currentUrl = initialUrl;
  let method = (options.method || 'GET').toUpperCase();
  let body = options.body;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await validatePublicHttpUrl(currentUrl);
    const forwardHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept:
        options.headers?.accept ||
        'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    };
    for (const hName of ['content-type', 'authorization', 'x-csrf-token', 'range']) {
      if (options.headers?.[hName]) {
        forwardHeaders[hName] = options.headers[hName];
      }
    }
    const resp = await fetch(safeUrl.toString(), {
      method,
      redirect: 'manual',
      headers: forwardHeaders,
      body: method !== 'GET' && method !== 'HEAD' && body ? new Uint8Array(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) break;
      currentUrl = new URL(location, safeUrl).toString();
      if (resp.status === 301 || resp.status === 302 || resp.status === 303) {
        method = 'GET';
        body = undefined;
      }
      continue;
    }

    return { finalUrl: safeUrl.toString(), response: resp };
  }
  throw new Error('Too many redirects.');
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveStaticProxyUrl(rawAttr: string, finalUrl: string, ptSuffix: string, endpoint: 'proxy' | 'web'): string | null {
  const trimmed = rawAttr.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    /^data:/i.test(trimmed) ||
    /^blob:/i.test(trimmed) ||
    /^javascript:/i.test(trimmed) ||
    /^\/api\/(?:proxy|web)(?:[/?#]|$)/i.test(trimmed)
  ) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, finalUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    return `/api/${endpoint}?url=${encodeURIComponent(resolved.toString())}${ptSuffix}`;
  } catch {
    return null;
  }
}

function safeScriptJson(val: string): string {
  return JSON.stringify(val)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function rewriteHtmlForNoventra(html: string, finalUrl: string, proxyTicket?: string): string {
  const ptSuffix = proxyTicket ? `&pt=${encodeURIComponent(proxyTicket)}` : '';
  const baseTag = `<base href="${escapeHtmlAttr(finalUrl)}" />`;
  const earlyShimScript = `
<script>
(function () {
  var BASE_URL = ${safeScriptJson(finalUrl)};
  var PT_SUFFIX = ${safeScriptJson(ptSuffix)};
  var ORIGIN = window.location.origin;

  function isNoventraProxyPath(raw) {
    return /^\/api\/(?:proxy|web)(?:[/?#]|$)/i.test(raw);
  }

  function toTargetUrl(raw) {
    if (!raw || typeof raw !== 'string') return null;
    if (isNoventraProxyPath(raw) || raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('#') || raw.startsWith('javascript:')) return null;
    try {
      var parsed = new URL(raw, BASE_URL);
      if (parsed.origin === ORIGIN && !isNoventraProxyPath(parsed.pathname)) {
        return new URL(parsed.pathname + parsed.search + parsed.hash, BASE_URL).toString();
      }
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch (_) {}
    return null;
  }

  function toProxiedResource(raw, kind) {
    var resolved = toTargetUrl(raw);
    if (!resolved) return null;
    return '/api/' + (kind === 'web' ? 'web' : 'proxy') + '?url=' + encodeURIComponent(resolved) + PT_SUFFIX;
  }

  // Restore real target pathname before SPA routers read window.location.pathname
  try {
    var targetParsed = new URL(BASE_URL);
    var targetPath = (targetParsed.pathname || '/') + (targetParsed.search || '') + (targetParsed.hash || '');
    var origPush = history.pushState.bind(history);
    var origReplace = history.replaceState.bind(history);
    try {
      origReplace(history.state, '', targetPath);
    } catch (_) {}
    history.pushState = function (state, title, url) {
      try {
        if (!url) return origPush(state, title);
        var next = new URL(String(url), BASE_URL);
        return origPush(state, title, (next.pathname || '/') + (next.search || '') + (next.hash || ''));
      } catch (_) {}
    };
    history.replaceState = function (state, title, url) {
      try {
        if (!url) return origReplace(state, title);
        var next = new URL(String(url), BASE_URL);
        return origReplace(state, title, (next.pathname || '/') + (next.search || '') + (next.hash || ''));
      } catch (_) {}
    };
  } catch (_) {}

  // Prevent SPA ServiceWorker registration failures under proxied paths
  try {
    if (navigator && navigator.serviceWorker) {
      navigator.serviceWorker.register = function () {
        return Promise.resolve({
          installing: null,
          waiting: null,
          active: null,
          scope: '/',
          update: function () { return Promise.resolve(); },
          unregister: function () { return Promise.resolve(true); },
          addEventListener: function () {},
          removeEventListener: function () {}
        });
      };
    }
  } catch (_) {}

  // Intercept dynamic script/link/iframe creation so lazy chunks & stylesheets stay unblocked without CORS credential errors
  try {
    var origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      try {
        var lowerName = String(name || '').toLowerCase();
        var tag = this.tagName;
        if (lowerName === 'integrity' || lowerName === 'crossorigin') {
          if (tag === 'SCRIPT' || tag === 'LINK') return;
        }
        if ((tag === 'SCRIPT' || tag === 'EMBED') && lowerName === 'src') {
          var p = toProxiedResource(String(value || ''), 'proxy');
          if (p) return origSetAttr.call(this, name, p);
        }
        if (tag === 'LINK' && lowerName === 'href') {
          var rel = (this.getAttribute('rel') || '').toLowerCase();
          if (!rel || rel.indexOf('stylesheet') !== -1 || rel.indexOf('modulepreload') !== -1 || rel.indexOf('preload') !== -1 || rel.indexOf('manifest') !== -1) {
            var pLink = toProxiedResource(String(value || ''), 'proxy');
            if (pLink) return origSetAttr.call(this, name, pLink);
          }
        }
        if (tag === 'IFRAME' && lowerName === 'src') {
          var pFrame = toProxiedResource(String(value || ''), 'web');
          if (pFrame) return origSetAttr.call(this, name, pFrame);
        }
      } catch (_) {}
      return origSetAttr.call(this, name, value);
    };

    var scriptSrcDesc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
    if (scriptSrcDesc && scriptSrcDesc.set) {
      Object.defineProperty(HTMLScriptElement.prototype, 'src', {
        configurable: true,
        enumerable: scriptSrcDesc.enumerable,
        get: scriptSrcDesc.get,
        set: function (val) {
          var p = toProxiedResource(String(val || ''), 'proxy');
          return scriptSrcDesc.set.call(this, p || val);
        }
      });
    }

    var linkHrefDesc = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'href');
    if (linkHrefDesc && linkHrefDesc.set) {
      Object.defineProperty(HTMLLinkElement.prototype, 'href', {
        configurable: true,
        enumerable: linkHrefDesc.enumerable,
        get: linkHrefDesc.get,
        set: function (val) {
          var rel = (this.rel || '').toLowerCase();
          if (!rel || rel.indexOf('stylesheet') !== -1 || rel.indexOf('modulepreload') !== -1 || rel.indexOf('preload') !== -1 || rel.indexOf('manifest') !== -1) {
            var p = toProxiedResource(String(val || ''), 'proxy');
            if (p) return linkHrefDesc.set.call(this, p);
          }
          return linkHrefDesc.set.call(this, val);
        }
      });
    }

    var scriptCrossDesc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'crossOrigin');
    if (scriptCrossDesc && scriptCrossDesc.set) {
      Object.defineProperty(HTMLScriptElement.prototype, 'crossOrigin', {
        configurable: true,
        get: function () { return null; },
        set: function () {}
      });
    }
    var linkCrossDesc = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'crossOrigin');
    if (linkCrossDesc && linkCrossDesc.set) {
      Object.defineProperty(HTMLLinkElement.prototype, 'crossOrigin', {
        configurable: true,
        get: function () { return null; },
        set: function () {}
      });
    }
  } catch (_) {}

  // Route window.open calls cleanly inside Noventra
  try {
    window.open = function (u) {
      var target = toTargetUrl(String(u || ''));
      if (target) {
        window.parent.postMessage({ type: 'NOVENTRA_NAVIGATE', url: target }, '*');
      }
      return null;
    };
  } catch (_) {}

  // Route relative/cross-origin fetch calls through /api/proxy (with direct fallback on 413 payload limits)
  try {
    var origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      window.fetch = function (input, init) {
        try {
          var rawUrl =
            typeof input === 'string'
              ? input
              : input instanceof URL
                ? input.toString()
                : (input && input.url) || '';
          if (rawUrl && !isNoventraProxyPath(rawUrl) && !rawUrl.startsWith('data:') && !rawUrl.startsWith('blob:')) {
            var resolved = toTargetUrl(rawUrl);
            if (resolved) {
              var proxied = '/api/proxy?url=' + encodeURIComponent(resolved) + PT_SUFFIX;
              var dispatchFetch = function (finalInit) {
                return origFetch.call(window, proxied, finalInit).then(function (resp) {
                  if (resp && resp.status === 413) {
                    return origFetch.call(window, resolved, finalInit);
                  }
                  return resp;
                });
              };
              if (typeof input === 'string' || input instanceof URL) {
                return dispatchFetch(init);
              }
              var reqMethod = (init && init.method) || input.method || 'GET';
              if (!init && reqMethod !== 'GET' && reqMethod !== 'HEAD' && typeof input.clone === 'function') {
                return input.clone().arrayBuffer().then(function (buf) {
                  return dispatchFetch({
                    method: reqMethod,
                    headers: input.headers,
                    body: buf && buf.byteLength ? buf : undefined,
                    signal: input.signal
                  });
                }).catch(function () {
                  return dispatchFetch({
                    method: reqMethod,
                    headers: input.headers,
                    signal: input.signal
                  });
                });
              }
              return dispatchFetch(init || {
                method: reqMethod,
                headers: input.headers,
                signal: input.signal
              });
            }
          }
        } catch (_) {}
        return origFetch.apply(this, arguments);
      };
    }
  } catch (_) {}

  // Route XHR calls through /api/proxy
  try {
    var origXhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      try {
        if (typeof url === 'string' && !isNoventraProxyPath(url) && !url.startsWith('data:') && !url.startsWith('blob:')) {
          var resolved = toTargetUrl(url);
          if (resolved) {
            arguments[1] = '/api/proxy?url=' + encodeURIComponent(resolved) + PT_SUFFIX;
          }
        }
      } catch (_) {}
      return origXhrOpen.apply(this, arguments);
    };
  } catch (_) {}

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented) return;
    var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link) return;
    var href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    var abs = toTargetUrl(href);
    if (abs) {
      e.preventDefault();
      window.parent.postMessage({ type: 'NOVENTRA_NAVIGATE', url: abs }, '*');
    }
  }, false);

  document.addEventListener('submit', function (e) {
    if (e.defaultPrevented) return;
    var form = e.target;
    if (!form || form.tagName !== 'FORM') return;
    var method = (form.getAttribute('method') || 'GET').toUpperCase();
    if (method !== 'GET') return;
    var action = form.getAttribute('action') || BASE_URL;
    var abs = toTargetUrl(action);
    if (!abs) return;
    try {
      e.preventDefault();
      var u = new URL(abs);
      var fd = new FormData(form);
      fd.forEach(function (val, key) {
        if (typeof val === 'string') u.searchParams.set(key, val);
      });
      window.parent.postMessage({ type: 'NOVENTRA_NAVIGATE', url: u.toString() }, '*');
    } catch (_) {}
  }, false);
})();
</script>`;

  let out = html;
  // Strip upstream <base> tags, CSP & frame-restricting meta tags, integrity hashes, and crossorigin attributes
  out = out.replace(/<base\b[^>]*>/gi, '');
  out = out.replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy[^"']*["']?[^>]*>/gi, '');
  out = out.replace(/<meta[^>]*http-equiv=["']?X-Frame-Options["']?[^>]*>/gi, '');
  out = out.replace(/\sintegrity=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  out = out.replace(/\scrossorigin(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, '');

  // Rewrite static <script src="...">, <link href="...">, <embed src="...">, <object data="...">, and <iframe src="...">
  out = out.replace(/<script\b([^>]*?)\bsrc=(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>/gi, (full, pre, q1, q2, q3, post) => {
    const raw = q1 ?? q2 ?? q3 ?? '';
    const proxied = resolveStaticProxyUrl(raw, finalUrl, ptSuffix, 'proxy');
    if (!proxied) return full;
    return `<script${pre}src="${escapeHtmlAttr(proxied)}"${post}>`;
  });

  out = out.replace(/<link\b([^>]*?)\bhref=(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>/gi, (full, pre, q1, q2, q3, post) => {
    const raw = q1 ?? q2 ?? q3 ?? '';
    const combined = `${pre} ${post}`;
    if (!/\brel=(?:"[^"]*(?:stylesheet|modulepreload|manifest|preload)[^"]*"|'[^']*(?:stylesheet|modulepreload|manifest|preload)[^']*'|(?:stylesheet|modulepreload|manifest|preload))/i.test(combined)) {
      return full;
    }
    const proxied = resolveStaticProxyUrl(raw, finalUrl, ptSuffix, 'proxy');
    if (!proxied) return full;
    return `<link${pre}href="${escapeHtmlAttr(proxied)}"${post}>`;
  });

  out = out.replace(/<embed\b([^>]*?)\bsrc=(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>/gi, (full, pre, q1, q2, q3, post) => {
    const raw = q1 ?? q2 ?? q3 ?? '';
    const proxied = resolveStaticProxyUrl(raw, finalUrl, ptSuffix, 'proxy');
    if (!proxied) return full;
    return `<embed${pre}src="${escapeHtmlAttr(proxied)}"${post}>`;
  });

  out = out.replace(/<object\b([^>]*?)\bdata=(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>/gi, (full, pre, q1, q2, q3, post) => {
    const raw = q1 ?? q2 ?? q3 ?? '';
    const proxied = resolveStaticProxyUrl(raw, finalUrl, ptSuffix, 'proxy');
    if (!proxied) return full;
    return `<object${pre}data="${escapeHtmlAttr(proxied)}"${post}>`;
  });

  out = out.replace(/<iframe\b([^>]*?)\bsrc=(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>/gi, (full, pre, q1, q2, q3, post) => {
    const raw = q1 ?? q2 ?? q3 ?? '';
    const proxied = resolveStaticProxyUrl(raw, finalUrl, ptSuffix, 'web');
    if (!proxied) return full;
    return `<iframe${pre}src="${escapeHtmlAttr(proxied)}"${post}>`;
  });

  if (/<head[^>]*>/i.test(out)) {
    out = out.replace(/<head[^>]*>/i, (m) => `${m}\n${baseTag}\n${earlyShimScript}`);
  } else {
    out = `${baseTag}\n${earlyShimScript}\n${out}`;
  }

  return out;
}

async function fetchDuckDuckGoResults(query: string): Promise<{
  instant: { heading: string; abstract: string; url: string; image: string } | null;
  results: SearchResultItem[];
}> {
  const results: SearchResultItem[] = [];
  let instant: { heading: string; abstract: string; url: string; image: string } | null = null;

  const [htmlOutcome, iaOutcome] = await Promise.allSettled([
    fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(6000),
    }),
    fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      }
    ),
  ]);

  if (iaOutcome.status === 'fulfilled' && iaOutcome.value.ok) {
    try {
      const iaData = (await iaOutcome.value.json()) as {
        Heading?: string;
        AbstractText?: string;
        AbstractURL?: string;
        Image?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };
      if (iaData.AbstractText && iaData.AbstractURL) {
        instant = {
          heading: iaData.Heading || query,
          abstract: iaData.AbstractText,
          url: iaData.AbstractURL,
          image: iaData.Image
            ? iaData.Image.startsWith('http')
              ? iaData.Image
              : `https://duckduckgo.com${iaData.Image}`
            : '',
        };
      }
      if (Array.isArray(iaData.RelatedTopics)) {
        for (const topic of iaData.RelatedTopics) {
          if (topic.Text && topic.FirstURL && results.length < 8) {
            results.push({
              title: topic.Text.split(' - ')[0].slice(0, 90),
              url: topic.FirstURL,
              snippet: topic.Text,
              source: 'DuckDuckGo',
            });
          }
        }
      }
    } catch {
      // Ignore IA parse failure
    }
  }

  if (htmlOutcome.status === 'fulfilled' && htmlOutcome.value.ok) {
    try {
      const html = await htmlOutcome.value.text();
      const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

      const links: Array<{ url: string; title: string }> = [];
      let match: RegExpExecArray | null;
      while ((match = linkRegex.exec(html)) !== null && links.length < 10) {
        const cleanUrl = normalizeDuckDuckGoUrl(decodeHtml(match[1]));
        const cleanTitle = decodeHtml(match[2]);
        if (cleanTitle && cleanUrl.startsWith('http')) {
          links.push({ url: cleanUrl, title: cleanTitle });
        }
      }

      const snippets: string[] = [];
      while ((match = snippetRegex.exec(html)) !== null && snippets.length < 10) {
        snippets.push(decodeHtml(match[1]));
      }

      if (links.length > 0) {
        const htmlItems: SearchResultItem[] = links.map((l, idx) => ({
          title: l.title,
          url: l.url,
          snippet: snippets[idx] || l.url,
          source: 'Web Result',
        }));
        return { instant, results: htmlItems };
      }
    } catch {
      // Ignore HTML parse failure
    }
  }

  if (results.length === 0) {
    try {
      const wikiRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          query
        )}&format=json&utf8=1&srlimit=8`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (wikiRes.ok) {
        const wikiData = (await wikiRes.json()) as {
          query?: { search?: Array<{ title: string; snippet: string }> };
        };
        const items = wikiData.query?.search || [];
        for (const item of items) {
          results.push({
            title: item.title,
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`,
            snippet: decodeHtml(item.snippet),
            source: 'Wikipedia',
          });
        }
      }
    } catch {
      // Ignore fallback error
    }
  }

  return { instant, results };
}

export async function createNoventraApp(options?: {
  skipVite?: boolean;
}): Promise<express.Express> {
  await ensureDbReady();
  const app = express();

  app.set('trust proxy', 1);

  // Strict CORS handling for GitHub Pages and configured frontend origins
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string') {
      res.setHeader('Vary', 'Origin');
      if (isAllowedCorsOrigin(origin, req)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader(
          'Access-Control-Allow-Methods',
          'GET, POST, PUT, PATCH, DELETE, OPTIONS'
        );
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With'
        );
        res.setHeader('Access-Control-Max-Age', '86400');

        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      } else if (req.method === 'OPTIONS') {
        res.status(403).json({ error: 'CORS origin not allowed.' });
        return;
      } else if (req.path.startsWith('/api/') && req.method !== 'GET' && req.method !== 'HEAD') {
        res.status(403).json({ error: 'Cross-origin request denied.' });
        return;
      }
    }
    next();
  });

  app.get('/api/search', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const engine = req.query.engine === 'duckduckgo' ? 'duckduckgo' : 'google';

    if (!rawQuery) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }

    const q = rawQuery.slice(0, 200);
    const externalUrl =
      engine === 'duckduckgo'
        ? `https://duckduckgo.com/?q=${encodeURIComponent(q)}`
        : `https://www.google.com/search?q=${encodeURIComponent(q)}`;

    try {
      const { instant, results } = await fetchDuckDuckGoResults(q);
      res.json({
        query: q,
        engine,
        externalUrl,
        instant,
        results,
      });
    } catch {
      res.json({
        query: q,
        engine,
        externalUrl,
        instant: null,
        results: [],
      });
    }
  });

  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }
    const q = rawQuery.slice(0, 120);
    try {
      const ytRes = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!ytRes.ok) {
        res.status(502).json({ error: 'YouTube search temporarily unavailable.' });
        return;
      }
      const html = await ytRes.text();
      const match =
        html.match(/var ytInitialData = (\{.*?\});<\/script>/s) ||
        html.match(/ytInitialData\s*=\s*(\{.*?\});/s);
      if (!match) {
        res.json({ results: [] });
        return;
      }
      const data = JSON.parse(match[1]) as {
        contents?: {
          twoColumnSearchResultsRenderer?: {
            primaryContents?: {
              sectionListRenderer?: {
                contents?: Array<{
                  itemSectionRenderer?: {
                    contents?: Array<{
                      videoRenderer?: {
                        videoId?: string;
                        title?: { runs?: Array<{ text?: string }> };
                        ownerText?: { runs?: Array<{ text?: string }> };
                        lengthText?: { simpleText?: string };
                      };
                    }>;
                  };
                }>;
              };
            };
          };
        };
      };
      const contents =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
          ?.contents || [];
      const results: Array<{ id: string; title: string; channel: string; duration: string }> = [];
      for (const sec of contents) {
        for (const c of sec?.itemSectionRenderer?.contents || []) {
          const v = c.videoRenderer;
          if (v?.videoId && /^[a-zA-Z0-9_-]{11}$/.test(v.videoId)) {
            results.push({
              id: v.videoId,
              title: v.title?.runs?.map((r) => r.text || '').join('') || 'YouTube Video',
              channel: v.ownerText?.runs?.[0]?.text || 'YouTube',
              duration: v.lengthText?.simpleText || 'Live',
            });
          }
          if (results.length >= 14) break;
        }
        if (results.length >= 14) break;
      }
      res.json({ results });
    } catch {
      res.status(502).json({ error: 'Unable to fetch YouTube search results.' });
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    const persistence = getDbPersistenceInfo();
    res.json({ ok: true, service: 'noventra-api', storage: persistence.mode });
  });

  const authJsonParser = express.json({ limit: '64kb' });

  app.get('/api/auth/bootstrap-status', (_req: Request, res: Response) => {
    res.json({ ok: true, ownerSetupAvailable: isOwnerSetupConfigured() });
  });

  app.get('/api/auth/me', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const extracted = extractSessionToken(req);
      if (!extracted) {
        res.json({ user: null });
        return;
      }
      const lookup = await getUserBySessionToken(extracted.token);
      if (!lookup) {
        clearSessionCookie(res);
        res.json({ user: null });
        return;
      }
      if (lookup.statusError) {
        clearSessionCookie(res);
        res.status(403).json({ user: null, error: lookup.statusError });
        return;
      }
      res.json({ user: lookup.user });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/auth/saved-profiles',
    authJsonParser,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!checkAuthRateLimit(req.ip || '')) {
          res.status(429).json({ error: 'Too many requests. Please wait a few minutes.' });
          return;
        }
        const usernames = (req.body as { usernames?: unknown })?.usernames;
        const profiles = await resolveSavedProfiles(usernames);
        res.json({ profiles });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/auth/last-route',
    authJsonParser,
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const user = req.authUser!;
        const route = (req.body as { route?: unknown })?.route;
        const saved = await updateUserLastRoute(user.id, user.role, route);
        res.json({ lastRoute: saved });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/auth/register',
    authJsonParser,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!checkAuthRateLimit(req.ip || '')) {
          res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
          return;
        }
        const { username, password, rememberMe } = (req.body || {}) as {
          username?: unknown;
          password?: unknown;
          rememberMe?: unknown;
        };
        const result = await registerRegularUser(username, password);
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        const remember = Boolean(rememberMe);
        const session = await createSession(result.user.id, remember);
        setSessionCookie(res, session.token, remember);
        res.status(201).json({
          user: result.user,
          sessionToken: session.token,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/auth/claim-admin',
    authJsonParser,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!checkOwnerSetupRateLimit(req.ip || '')) {
          res.status(429).json({ error: 'Too many owner setup attempts. Please wait 15 minutes.' });
          return;
        }
        const { username, setupKey, password, rememberMe } = (req.body || {}) as {
          username?: unknown;
          setupKey?: unknown;
          password?: unknown;
          rememberMe?: unknown;
        };
        const result = await claimAdminAccount(username, setupKey, password);
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        const remember = Boolean(rememberMe);
        const session = await createSession(result.user.id, remember);
        setSessionCookie(res, session.token, remember);
        res.status(201).json({
          user: result.user,
          sessionToken: session.token,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/auth/login',
    authJsonParser,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!checkAuthRateLimit(req.ip || '')) {
          res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
          return;
        }
        const { username, password, rememberMe } = (req.body || {}) as {
          username?: unknown;
          password?: unknown;
          rememberMe?: unknown;
        };
        const result = await authenticateUser(username, password);
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        const remember = Boolean(rememberMe);
        const session = await createSession(result.user.id, remember);
        setSessionCookie(res, session.token, remember);
        res.json({
          user: result.user,
          sessionToken: session.token,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post('/api/auth/logout', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const extracted = extractSessionToken(req);
      if (extracted) {
        if (!verifyMutationCsrf(req, extracted.viaCookie)) {
          res.status(403).json({ error: 'CSRF validation failed.' });
          return;
        }
        await revokeSessionByToken(extracted.token);
      }
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/auth/change-password',
    authJsonParser,
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const user = req.authUser!;
        const { currentPassword, newPassword } = (req.body || {}) as {
          currentPassword?: unknown;
          newPassword?: unknown;
        };
        const outcome = await changeOwnPassword(
          user.id,
          user.username.toLowerCase(),
          currentPassword,
          newPassword
        );
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        await revokeUserSessions(user.id);
        const freshSession = await createSession(user.id, true);
        setSessionCookie(res, freshSession.token, true);
        res.json({ ok: true, sessionToken: freshSession.token });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/auth/proxy-ticket',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const user = req.authUser!;
        if (user.role !== OWNER_ROLE_ID && !user.permissions.includes('unblocker')) {
          res.status(403).json({ error: 'Unblocker permission is disabled for your account.' });
          return;
        }
        const ticket = await mintProxyTicket(user.id);
        res.json({ ticket });
      } catch (err) {
        next(err);
      }
    }
  );

  // Owner Control Console APIs (Strictly restricted to OWNER server-side — ADMIN has zero account/user access)
  app.get(
    '/api/admin/users',
    requireAuth,
    requireOwner,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
        const statusFilter: 'all' | UserStatus =
          rawStatus === 'active' || rawStatus === 'suspended' || rawStatus === 'banned'
            ? rawStatus
            : 'all';
        const data = await listAllUsersForAdmin(q, statusFilter, req.authUser!);
        res.json(data);
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/admin/roles',
    requireAuth,
    requireOwner,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const allRoles = await listAllRoles();
        const roles =
          req.authUser?.role === OWNER_ROLE_ID
            ? allRoles
            : allRoles.filter((r) => r.id !== OWNER_ROLE_ID);
        res.json({ roles });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/roles',
    authJsonParser,
    requireAuth,
    requireOwner,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { name, color, permissions } = (req.body || {}) as {
          name?: unknown;
          color?: unknown;
          permissions?: unknown;
        };
        const outcome = await createCustomRole(name, color, permissions);
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.status(201).json({ role: outcome.role });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/admin/roles/:id',
    authJsonParser,
    requireAuth,
    requireOwner,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const roleId = String(req.params.id || '');
        const { name, color, permissions } = (req.body || {}) as {
          name?: unknown;
          color?: unknown;
          permissions?: unknown;
        };
        const outcome = await updateRoleConfig(roleId, { name, color, permissions });
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.json({ role: outcome.role });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/admin/roles/:id',
    requireAuth,
    requireOwner,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const roleId = String(req.params.id || '');
        const outcome = await deleteCustomRole(roleId);
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/admin/users/:id/role',
    authJsonParser,
    requireAuth,
    requireOwner,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const targetId = String(req.params.id || '');
        const roleId = (req.body as { roleId?: unknown })?.roleId;
        const outcome = await ownerAssignUserRole(targetId, roleId, req.authUser!);
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.json({ user: outcome.user });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/admin/users/:id/status',
    authJsonParser,
    requireAuth,
    requireOwner,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const targetId = String(req.params.id || '');
        const nextStatus = (req.body as { status?: unknown })?.status;
        if (nextStatus !== 'active' && nextStatus !== 'suspended' && nextStatus !== 'banned') {
          res.status(400).json({ error: 'Invalid account status.' });
          return;
        }
        const outcome = await adminUpdateUserStatus(targetId, nextStatus, req.authUser!);
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.json({ user: outcome.user });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/admin/users/:id/permissions',
    authJsonParser,
    requireAuth,
    requireOwner,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const targetId = String(req.params.id || '');
        const permissions = (req.body as { permissions?: unknown })?.permissions;
        const outcome = await adminUpdateUserPermissions(targetId, permissions, req.authUser!);
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.json({ user: outcome.user });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/admin/users/:id/reset-password',
    authJsonParser,
    requireAuth,
    requireOwner,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const targetId = String(req.params.id || '');
        const newPassword = (req.body as { newPassword?: unknown })?.newPassword;
        const outcome = await adminResetUserPassword(targetId, newPassword, req.authUser!);
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/admin/users/:id',
    requireAuth,
    requireOwner,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const targetId = String(req.params.id || '');
        const outcome = await adminDeleteUser(targetId, req.authUser!);
        if (!outcome.ok) {
          res.status(outcome.status).json({ error: outcome.error });
          return;
        }
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.all(
    '/api/proxy',
    requireWebOrProxyAuth,
    express.raw({ type: '*/*', limit: '2mb' }),
    async (req: AuthenticatedRequest, res: Response) => {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'Missing url parameter.' });
        return;
      }

      try {
        const incomingHeaders: Record<string, string> = {};
        for (const hName of ['accept', 'content-type', 'authorization', 'x-csrf-token', 'range']) {
          const val = req.headers[hName];
          if (typeof val === 'string' && val) {
            incomingHeaders[hName] = val;
          }
        }
        const bodyBuf = Buffer.isBuffer(req.body) ? req.body : undefined;
        const { finalUrl, response } = await fetchPublicWithRedirects(rawUrl, {
          method: req.method,
          headers: incomingHeaders,
          body: bodyBuf,
        });

        const declaredLength = Number(response.headers.get('content-length') || 0);
        if (
          (req.method === 'GET' || req.method === 'HEAD') &&
          Number.isFinite(declaredLength) &&
          declaredLength > 4 * 1024 * 1024
        ) {
          res.redirect(307, finalUrl);
          return;
        }

        const contentType = response.headers.get('content-type') || 'application/octet-stream';
        const rawBuf = Buffer.from(await response.arrayBuffer());
        const acceptEncoding = String(req.headers['accept-encoding'] || '');
        const isCompressible =
          /text\/|javascript|ecmascript|json|xml|svg|wasm/i.test(contentType);

        if (rawBuf.length > 4 * 1024 * 1024) {
          if (
            isCompressible &&
            acceptEncoding.includes('gzip')
          ) {
            const gz = zlib.gzipSync(rawBuf, { level: 6 });
            if (gz.length <= 4 * 1024 * 1024) {
              res.status(response.status);
              res.setHeader('Content-Type', contentType);
              res.setHeader('Content-Encoding', 'gzip');
              res.setHeader('Vary', 'Accept-Encoding');
              res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
              res.send(gz);
              return;
            }
          }
          if (req.method === 'GET' || req.method === 'HEAD') {
            res.redirect(307, finalUrl);
            return;
          }
          res.status(413).send('Proxied payload too large.');
          return;
        }

        res.status(response.status);
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        if (isCompressible && rawBuf.length > 24 * 1024 && acceptEncoding.includes('gzip')) {
          const gz = zlib.gzipSync(rawBuf, { level: 6 });
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.send(gz);
          return;
        }
        res.send(rawBuf);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Proxy request failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.get('/api/web', requireWebOrProxyAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).send('Missing url parameter.');
      return;
    }

    try {
      const { finalUrl, response } = await fetchPublicWithRedirects(rawUrl);
      const contentType = response.headers.get('content-type') || 'text/html';

      if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
        const html = await response.text();
        const rewritten = rewriteHtmlForNoventra(html, finalUrl, req.proxyTicket);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(rewritten);
      } else {
        const buf = Buffer.from(await response.arrayBuffer());
        if (buf.length > 4 * 1024 * 1024) {
          res.redirect(307, finalUrl);
          return;
        }
        res.setHeader('Content-Type', contentType);
        res.send(buf);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load webpage.';
      let safeHref = '';
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          safeHref = parsed.toString();
        }
      } catch {
        safeHref = '';
      }
      res.status(502).setHeader('Content-Type', 'text/html; charset=utf-8').send(`
        <!doctype html>
        <html>
          <body style="font-family:system-ui,sans-serif;background:#130c21;color:#f3e8ff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
            <div style="max-width:460px;text-align:center;background:#1e1433;border:1px solid #4c2e82;border-radius:16px;padding:24px;">
              <h2 style="margin:0 0 8px;font-size:18px;">Unable to load page inside Noventra Unblocker</h2>
              <p style="margin:0 0 16px;font-size:13px;color:#c4b5fd;">${escapeHtmlAttr(message)}</p>
              ${
                safeHref
                  ? `<a href="${escapeHtmlAttr(safeHref)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;padding:9px 18px;border-radius:999px;font-size:13px;font-weight:600;">Open Directly</a>`
                  : ''
              }
            </div>
          </body>
        </html>
      `);
    }
  });

  // Protect playable app/game HTML routes while keeping public catalogs and logos accessible
  const PROTECTED_PREFIXES = ['/games', '/apps'];
  const AI_APP_PREFIXES = ['/apps/minimax-bot', '/apps/prompt-builder'];
  app.use(async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    let decodedPath = req.path || '/';
    try {
      decodedPath = decodeURIComponent(decodedPath);
    } catch {
      res.status(400).json({ error: 'Invalid path.' });
      return;
    }
    const normalizedPath = decodedPath.replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();

    // Public game catalog manifests and section catalogs/logos never require authentication
    const isPublicCatalogRequest =
      (req.method === 'GET' || req.method === 'HEAD') &&
      (normalizedPath === '/games/catalog.json' ||
        /^\/games\/[^/]+\/game\.json$/.test(normalizedPath) ||
        normalizedPath.startsWith('/catalogs/') ||
        normalizedPath.startsWith('/logos/'));
    if (isPublicCatalogRequest) {
      next();
      return;
    }

    const isProtected = PROTECTED_PREFIXES.some(
      (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`)
    );
    if (!isProtected) {
      next();
      return;
    }

    const sendDenied = (status: number, message: string) => {
      const wantsJson =
        normalizedPath.endsWith('.json') ||
        Boolean(req.headers.accept && req.headers.accept.includes('application/json'));
      if (wantsJson) {
        res.status(status).json({ error: message });
        return;
      }
      res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(`
        <!doctype html>
        <html>
          <body style="font-family:system-ui,sans-serif;background:#120b21;color:#f3e8ff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
            <div style="max-width:440px;text-align:center;background:#1b1230;border:1px solid #3a2863;border-radius:20px;padding:28px;">
              <h1 style="margin:0 0 8px;font-size:20px;">Authentication Required</h1>
              <p style="margin:0 0 18px;font-size:13px;color:#c4b5fd;">${escapeHtmlAttr(message)}</p>
              <a href="/" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;padding:10px 20px;border-radius:12px;font-size:13px;font-weight:600;">Go to Account Selection</a>
            </div>
          </body>
        </html>
      `);
    };

    const extracted = extractSessionToken(req);
    if (!extracted) {
      sendDenied(401, 'Sign in to Noventra to access games, apps, and activities.');
      return;
    }
    try {
      const lookup = await getUserBySessionToken(extracted.token);
      if (!lookup) {
        clearSessionCookie(res);
        sendDenied(401, 'Session expired. Please sign in again.');
        return;
      }
      if (lookup.statusError) {
        clearSessionCookie(res);
        sendDenied(403, lookup.statusError);
        return;
      }

      const user = lookup.user;
      if (user.role !== OWNER_ROLE_ID) {
        if (normalizedPath.startsWith('/games/') && !user.permissions.includes('games')) {
          sendDenied(403, 'Games access is disabled for your account.');
          return;
        }
        if (normalizedPath.startsWith('/apps/')) {
          const isAiApp = AI_APP_PREFIXES.some(
            (p) => normalizedPath === p || normalizedPath.startsWith(`${p}/`)
          );
          if (isAiApp && !user.permissions.includes('ai')) {
            sendDenied(403, 'AI access is disabled for your account.');
            return;
          }
          if (!isAiApp && !user.permissions.includes('apps')) {
            sendDenied(403, 'Apps access is disabled for your account.');
            return;
          }
        }
      }

      req.authUser = user;
      next();
    } catch (err) {
      next(err);
    }
  });

  if (!options?.skipVite && process.env.NODE_ENV !== 'production' && process.env.VERCEL !== '1') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!options?.skipVite) {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndex = path.join(distDir, 'index.html');
    if (fs.existsSync(distIndex)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response, next: NextFunction) => {
        if (req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(distIndex);
      });
    } else {
      app.get('/', (_req: Request, res: Response) => {
        res.json({ ok: true, service: 'noventra-api' });
      });
    }
  }

  // Global JSON error handler for unexpected database/server errors
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    console.error('[Noventra API Error]', err);
    if (res.headersSent) return;
    const message = 'Internal server error.';
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: message });
    } else {
      res.status(500).send(message);
    }
  });

  return app;
}

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const app = await createNoventraApp();

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Noventra server listening on port ${port}`);
  });

  const shutdown = () => {
    server.close(async () => {
      await closeAuthDb();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  startServer();
}
