import express from 'express';
import type { Request, Response } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

async function fetchPublicWithRedirects(initialUrl: string, maxRedirects = 4): Promise<{
  finalUrl: string;
  response: globalThis.Response;
}> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await validatePublicHttpUrl(currentUrl);
    const resp = await fetch(safeUrl.toString(), {
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(9000),
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) break;
      currentUrl = new URL(location, safeUrl).toString();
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

function rewriteHtmlForNoventra(html: string, finalUrl: string): string {
  const baseTag = `<base href="${escapeHtmlAttr(finalUrl)}" />`;
  const bridgeScript = `
<script>
(function () {
  document.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link) return;
    var href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    try {
      var abs = new URL(href, ${JSON.stringify(finalUrl)}).toString();
      if (abs.startsWith('http://') || abs.startsWith('https://')) {
        e.preventDefault();
        window.parent.postMessage({ type: 'NOVENTRA_NAVIGATE', url: abs }, '*');
      }
    } catch (_) {}
  }, true);
})();
</script>`;

  let out = html;
  // Remove CSP meta tags that restrict sandboxed rendering
  out = out.replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '');

  if (/<head[^>]*>/i.test(out)) {
    out = out.replace(/<head[^>]*>/i, (m) => `${m}\n${baseTag}`);
  } else {
    out = `${baseTag}\n${out}`;
  }

  if (/<\/body>/i.test(out)) {
    out = out.replace(/<\/body>/i, `${bridgeScript}\n</body>`);
  } else {
    out = `${out}\n${bridgeScript}`;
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

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.get('/api/search', async (req: Request, res: Response) => {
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

  app.get('/api/web', async (req: Request, res: Response) => {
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
        const rewritten = rewriteHtmlForNoventra(html, finalUrl);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(rewritten);
      } else {
        const buf = Buffer.from(await response.arrayBuffer());
        res.setHeader('Content-Type', contentType);
        res.send(buf);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load webpage.';
      res.status(502).setHeader('Content-Type', 'text/html; charset=utf-8').send(`
        <!doctype html>
        <html>
          <body style="font-family:system-ui,sans-serif;background:#130c21;color:#f3e8ff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
            <div style="max-width:460px;text-align:center;background:#1e1433;border:1px solid #4c2e82;border-radius:16px;padding:24px;">
              <h2 style="margin:0 0 8px;font-size:18px;">Unable to load page inside Noventra Reader</h2>
              <p style="margin:0 0 16px;font-size:13px;color:#c4b5fd;">${escapeHtmlAttr(message)}</p>
              <a href="${escapeHtmlAttr(rawUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;padding:9px 18px;border-radius:999px;font-size:13px;font-weight:600;">Open Directly</a>
            </div>
          </body>
        </html>
      `);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Noventra server listening on port ${port}`);
  });
}

startServer();
