interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsFetcher;
  API_BASE_URL?: string;
}

interface PublicEventPreview {
  id?: string;
  title?: string;
  description?: string;
  startsAt?: string;
  timezone?: string;
  venueName?: string;
  areaName?: string;
  landmarkHint?: string;
  flyerUrl?: string | null;
  status?: string;
}

const EVENT_PATH_RE = /^\/events\/([a-zA-Z0-9_-]{3,80})\/?$/;

const CRAWLER_UA_RE =
  /WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|Slackbot|Discordbot|LinkedInBot|Applebot|Signal|Viber|Pinterest|Embedly|SkypeUriPreview|Googlebot|bingbot|iMessage|CFNetwork/i;

function normalizeApiBase(raw: string | undefined): string | null {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.pathname.endsWith('/api/v1')) return parsed.toString().replace(/\/+$/, '');
    if (parsed.pathname === '' || parsed.pathname === '/') {
      return `${parsed.origin}/api/v1`;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function truncateText(raw: string, maxLen: number): string {
  const clean = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatEventDate(startsAt: string | undefined, timezone: string | undefined): string {
  if (!startsAt) return '';
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return '';
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Africa/Lusaka',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${fmt.format(date)} CAT`;
  } catch {
    return '';
  }
}

function resolveSafeImageUrl(
  flyerUrl: string | null | undefined,
  apiBase: string,
  siteOrigin: string,
): string {
  const fallback = `${siteOrigin}/pwa-512x512.png`;
  const raw = (flyerUrl || '').trim();
  if (!raw) return fallback;

  try {
    const resolved = raw.startsWith('/') ? new URL(raw, new URL(apiBase).origin) : new URL(raw);
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') {
      return fallback;
    }
    return resolved.toString();
  } catch {
    return fallback;
  }
}

function injectEventMeta(
  html: string,
  meta: {
    title: string;
    description: string;
    imageUrl: string;
    canonicalUrl: string;
  },
): string {
  const safeTitle = escapeHtml(meta.title);
  const safeDescription = escapeHtml(meta.description);
  const safeImage = escapeHtml(meta.imageUrl);
  const safeUrl = escapeHtml(meta.canonicalUrl);

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"[^>]*>/i,
    () => `<meta name="description" content="${safeDescription}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:title"[^>]*>/i,
    () => `<meta property="og:title" content="${safeTitle}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:description"[^>]*>/i,
    () => `<meta property="og:description" content="${safeDescription}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:image"[^>]*>/i,
    () => `<meta property="og:image" content="${safeImage}" />`,
  );

  const extraTags = [
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDescription}" />`,
    `<meta name="twitter:image" content="${safeImage}" />`,
  ].join('\n    ');

  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, () => `    ${extraTags}\n  </head>`);
  }
  return out;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return env.ASSETS.fetch(request);
    }

    const url = new URL(request.url);
    const match = EVENT_PATH_RE.exec(url.pathname);
    if (!match || match[1] === 'new') {
      return env.ASSETS.fetch(request);
    }

    const userAgent = request.headers.get('user-agent') || '';
    const forcePreview = url.searchParams.get('og_preview') === '1';
    if (!forcePreview && !CRAWLER_UA_RE.test(userAgent)) {
      return env.ASSETS.fetch(request);
    }

    const apiBase = normalizeApiBase(env.API_BASE_URL);
    if (!apiBase) {
      return env.ASSETS.fetch(request);
    }

    const eventId = match[1];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    try {
      const apiRes = await fetch(`${apiBase}/events/${encodeURIComponent(eventId)}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!apiRes.ok) {
        return env.ASSETS.fetch(request);
      }

      const event = (await apiRes.json()) as PublicEventPreview;
      if (!event?.title) {
        return env.ASSETS.fetch(request);
      }

      const shellRes = await env.ASSETS.fetch(new Request(new URL('/index.html', url.origin)));
      if (!shellRes.ok) {
        return env.ASSETS.fetch(request);
      }

      const shellHtml = await shellRes.text();
      const statusPrefix = event.status === 'cancelled' ? '[Cancelled] ' : '';
      const pageTitle = truncateText(`${statusPrefix}${event.title} · Pano Lusaka`, 110);

      const dateLabel = formatEventDate(event.startsAt, event.timezone);
      const placeLabel = [event.venueName, event.areaName].filter(Boolean).join(', ');
      const detailTail = event.landmarkHint || event.description || '';
      const rawDesc = [dateLabel, placeLabel, detailTail].filter(Boolean).join(' · ');
      const description = truncateText(
        rawDesc || 'Discover and host local events on a calm, mobile-first map across Lusaka, Zambia.',
        190,
      );

      const imageUrl = resolveSafeImageUrl(event.flyerUrl, apiBase, url.origin);
      const canonicalUrl = `${url.origin}/events/${encodeURIComponent(eventId)}`;

      const injectedHtml = injectEventMeta(shellHtml, {
        title: pageTitle,
        description,
        imageUrl,
        canonicalUrl,
      });

      const headers = new Headers(shellRes.headers);
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=300');
      headers.delete('Content-Length');

      return new Response(request.method === 'HEAD' ? null : injectedHtml, {
        status: 200,
        headers,
      });
    } catch {
      return env.ASSETS.fetch(request);
    } finally {
      clearTimeout(timer);
    }
  },
};
