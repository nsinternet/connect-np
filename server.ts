import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import https from 'https';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

interface GroundingSource {
  title: string;
  url: string;
  domain: string;
}

interface ParsedNewsArticle {
  id: string;
  headline: string;
  summary: string;
  category: string;
  location: string;
  publishedTime: string;
  sourceName: string;
  sourceUrl?: string;
  highlights?: string;
}

interface CachedNewsPayload {
  fetchedAt: string;
  expiresAt: number;
  data: {
    articles: ParsedNewsArticle[];
    sources: GroundingSource[];
    searchQueries: string[];
    fetchedAt: string;
    city: string;
    topics: string[];
    query: string;
  };
}

const newsCache = new Map<string, CachedNewsPayload>();
const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function sanitizeUrl(url?: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function parseJsonFromModelText(rawText: string): { articles?: unknown[] } | null {
  const cleaned = rawText.trim();
  if (!cleaned) return null;

  const candidates: string[] = [cleaned];

  const fencedMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch && fencedMatch[1]) {
    candidates.unshift(fencedMatch[1].trim());
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed)) {
          return { articles: parsed };
        }
        if (Array.isArray((parsed as { articles?: unknown[] }).articles)) {
          return parsed as { articles: unknown[] };
        }
      }
    } catch {
      // Try next candidate
    }
  }

  return null;
}

function normalizeArticles(
  rawArticles: unknown[],
  groundingSources: GroundingSource[],
  fallbackCity: string
): ParsedNewsArticle[] {
  const results: ParsedNewsArticle[] = [];

  for (let idx = 0; idx < rawArticles.length; idx++) {
    const item = rawArticles[idx];
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;

    const headline = String(record.headline || record.title || '').trim();
    const summary = String(record.summary || record.description || '').trim();
    if (!headline || !summary) continue;

    const category = String(record.category || 'Top Stories').trim().slice(0, 40);
    const location = String(record.location || fallbackCity || 'Nepal').trim().slice(0, 60);
    const publishedTime = String(record.publishedTime || record.time || 'Recent').trim().slice(0, 40);
    const highlights = typeof record.highlights === 'string' ? record.highlights.trim().slice(0, 220) : undefined;

    let sourceName = String(record.sourceName || record.source || '').trim().slice(0, 80);
    let sourceUrl = sanitizeUrl(record.sourceUrl || record.url);

    // Prefer authentic Google Search grounding URLs when matching or missing
    const matchedGrounding = groundingSources.find((src) => {
      if (sourceUrl && src.url === sourceUrl) return true;
      if (!sourceName) return false;
      const lowerName = sourceName.toLowerCase();
      return (
        src.title.toLowerCase().includes(lowerName) ||
        src.domain.toLowerCase().includes(lowerName.replace(/\s+/g, ''))
      );
    });

    if (matchedGrounding) {
      sourceUrl = matchedGrounding.url;
      if (!sourceName) {
        sourceName = matchedGrounding.title || matchedGrounding.domain;
      }
    } else if (!sourceUrl && groundingSources[idx]) {
      sourceUrl = groundingSources[idx].url;
      if (!sourceName) {
        sourceName = groundingSources[idx].title || groundingSources[idx].domain;
      }
    }

    if (!sourceName) {
      sourceName = sourceUrl ? extractDomain(sourceUrl) || 'Nepal News' : 'Google Search';
    }

    results.push({
      id: `np-news-${Date.now()}-${idx}`,
      headline: headline.slice(0, 200),
      summary: summary.slice(0, 480),
      category,
      location,
      publishedTime,
      sourceName,
      sourceUrl,
      highlights,
    });
  }

  return results;
}

function buildFallbackArticlesFromText(
  rawText: string,
  groundingSources: GroundingSource[],
  fallbackCity: string
): ParsedNewsArticle[] {
  const blocks = rawText
    .replace(/```[\s\S]*?```/g, '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 35);

  return blocks.slice(0, 6).map((block, idx) => {
    const lines = block.split('\n').map((l) => l.replace(/^[-*•\d.)\s]+/, '').replace(/\*\*/g, '').trim()).filter(Boolean);
    const headline = (lines[0] || 'Latest Update from Nepal').slice(0, 180);
    const summary = (lines.slice(1).join(' ') || lines[0] || '').slice(0, 420);
    const source = groundingSources[idx] || groundingSources[0];
    return {
      id: `np-news-txt-${Date.now()}-${idx}`,
      headline,
      summary,
      category: 'Nepal Update',
      location: fallbackCity || 'Nepal',
      publishedTime: 'Latest',
      sourceName: source?.title || source?.domain || 'Google Search',
      sourceUrl: source?.url,
    };
  });
}

function extractGroundingMetadata(response: unknown): {
  sources: GroundingSource[];
  searchQueries: string[];
} {
  const resp = response as {
    candidates?: Array<{
      groundingMetadata?: {
        webSearchQueries?: string[];
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };

  const metadata = resp?.candidates?.[0]?.groundingMetadata;
  const searchQueries = Array.isArray(metadata?.webSearchQueries)
    ? metadata.webSearchQueries.filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
    : [];

  const seenUrls = new Set<string>();
  const sources: GroundingSource[] = [];

  if (Array.isArray(metadata?.groundingChunks)) {
    for (const chunk of metadata.groundingChunks) {
      const safeUrl = sanitizeUrl(chunk?.web?.uri);
      if (!safeUrl || seenUrls.has(safeUrl)) continue;
      seenUrls.add(safeUrl);
      const domain = extractDomain(safeUrl);
      sources.push({
        title: (chunk?.web?.title || domain || 'Verified Source').trim().slice(0, 120),
        url: safeUrl,
        domain,
      });
    }
  }

  return { sources, searchQueries };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Allow cross-origin frontend deployments (e.g. custom domain with VITE_API_BASE_URL)
  app.use('/api', (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Media-Filename, Range'
    );
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Ensure popups (Firebase Google Sign-In) can always communicate via window.opener
  app.use((req: Request, res: Response, next) => {
    if (!req.path.startsWith('/api/')) {
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    }
    next();
  });

  // Same-origin Firebase Auth handler proxy (/__/auth/* and /__/firebase/*)
  // Eliminates cross-origin sessionStorage partitioning when VITE_FIREBASE_AUTH_DOMAIN matches the app domain
  let firebaseAuthHost = '';
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { authDomain?: string };
      if (typeof rawCfg.authDomain === 'string' && /^[a-z0-9.-]+\.(firebaseapp\.com|web\.app)$/i.test(rawCfg.authDomain)) {
        firebaseAuthHost = rawCfg.authDomain;
      }
    }
  } catch (err) {
    console.warn('Could not load firebase-applet-config.json for auth proxy:', err);
  }

  if (firebaseAuthHost) {
    app.use(['/__/auth', '/__/firebase'], (req: Request, res: Response) => {
      const forwardHeaders: http.OutgoingHttpHeaders = {
        host: firebaseAuthHost,
      };
      if (req.headers['user-agent']) forwardHeaders['user-agent'] = req.headers['user-agent'];
      if (req.headers['accept']) forwardHeaders['accept'] = req.headers['accept'];
      if (req.headers['accept-language']) forwardHeaders['accept-language'] = req.headers['accept-language'];
      if (req.headers['content-type']) forwardHeaders['content-type'] = req.headers['content-type'];
      if (req.headers['cookie']) forwardHeaders['cookie'] = req.headers['cookie'];

      const proxyReq = https.request(
        {
          hostname: firebaseAuthHost,
          port: 443,
          path: req.originalUrl,
          method: req.method,
          headers: forwardHeaders,
        },
        (proxyRes) => {
          const outHeaders: http.OutgoingHttpHeaders = {};
          for (const [k, v] of Object.entries(proxyRes.headers)) {
            if (!v) continue;
            const lower = k.toLowerCase();
            if (lower === 'x-frame-options' || lower === 'cross-origin-opener-policy') continue;
            if (lower === 'set-cookie' && Array.isArray(v)) {
              outHeaders[k] = v.map((cookieStr) => cookieStr.replace(/;\s*Domain=[^;]+/gi, ''));
              continue;
            }
            outHeaders[k] = v;
          }
          outHeaders['Cross-Origin-Opener-Policy'] = 'same-origin-allow-popups';
          res.writeHead(proxyRes.statusCode || 502, outHeaders);
          proxyRes.pipe(res);
        }
      );

      proxyReq.on('error', (err) => {
        console.error('Firebase auth proxy error:', err);
        if (!res.headersSent) {
          res.status(502).send('Authentication service temporarily unavailable.');
        } else {
          res.end();
        }
      });

      if (req.method !== 'GET' && req.method !== 'HEAD' && req.body && Object.keys(req.body).length > 0) {
        const bodyData = JSON.stringify(req.body);
        proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
        proxyReq.write(bodyData);
        proxyReq.end();
      } else {
        req.pipe(proxyReq);
      }
    });
  }

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'connect-nepal-api' });
  });

  // Public browser Google Maps JS API key config (sourced from server secrets)
  app.get('/api/maps/config', (_req: Request, res: Response) => {
    const apiKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    res.json({ apiKey });
  });

  // --- LIVE ALL RADIO & NEPAL FM DIRECTORY (Radio Browser API Proxy with Caching) ---
  const RADIO_MIRRORS = [
    'https://de1.api.radio-browser.info',
    'https://nl1.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
  ];
  const radioDirectoryCache = new Map<string, { expiresAt: number; stations: unknown[] }>();
  const RADIO_CACHE_TTL_MS = 10 * 60 * 1000;

  function inferNepalProvince(name: string, state: string, tags: string): string {
    const text = `${name} ${state} ${tags}`.toLowerCase();
    if (/kathmandu|lalitpur|bhaktapur|patan|bagmati|chitwan|bharatpur|hetauda|makwanpur|kavre|banepa|dhulikhel|sindhupalchok|nuwakot|dhading|rasuwa|dolakha|ramechhap|sindhuli|ujyaalo|kantipur|image|hits fm|kalika|synergy|sagarmatha|classic fm|radio audio|times fm|nepal fm|capital fm|radio nepal/.test(text)) {
      return 'Bagmati';
    }
    if (/pokhara|gandaki|kaski|tanahun|syangja|gorkha|lamjung|baglung|parbat|myagdi|mustang|manang|nawalpur|annapurna|machhapuchhre|fe?wa|himchuli/.test(text)) {
      return 'Gandaki';
    }
    if (/biratnagar|koshi|jhapa|birtamod|damak|dharan|itahari|sunsari|morang|ilam|dhankuta|saptakoshi|bhojpur|taplejung|panchthar|okhaldhunga|solukhumbu|udayapur|khotang|terhathum|sankhuwasabha|mechi/.test(text)) {
      return 'Koshi';
    }
    if (/birgunj|janakpur|madhesh|parsa|bara|rautahat|sarlahi|mahottari|dhanusha|siraha|saptari|rajbiraj|mithila|narayani/.test(text)) {
      return 'Madhesh';
    }
    if (/butwal|lumbini|bhairahawa|rupandehi|palpa|tansen|dang|ghorahi|tulsipur|nepalgunj|banke|bardiya|kapilvastu|gulmi|arghakhanchi|pyuthan|rolpa|rukum|bheri|rapti/.test(text)) {
      return 'Lumbini';
    }
    if (/surkhet|karnali|jumla|kalikot|dailekh|jajarkot|salyan|dolpa|mugu|humla|birendranagar|rara/.test(text)) {
      return 'Karnali';
    }
    if (/dhangadhi|kailali|mahendranagar|kanchanpur|dadeldhura|doti|achham|baitadi|bajhang|bajura|darchula|sudurpashchim|seti|mahakali|tikapur/.test(text)) {
      return 'Sudurpashchim';
    }
    return 'National';
  }

  function extractFmFrequency(name: string): string | undefined {
    const match = name.match(/\b((?:8[7-9]|9\d|10[0-8])(?:\.\d)?)\s*(?:mhz|fm)?\b/i);
    if (match && match[1]) {
      return `${match[1]} MHz`;
    }
    return undefined;
  }

  function isBlockedPrivateHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h.startsWith('127.') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return true;
    }
    return false;
  }

  async function fetchRadioBrowser(endpointPath: string): Promise<unknown[]> {
    for (const mirror of RADIO_MIRRORS) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const resp = await fetch(`${mirror}${endpointPath}`, {
          headers: {
            'User-Agent': 'ConnectNepalRadio/2.0',
            Accept: 'application/json',
          },
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (!resp.ok) continue;
        const data = await resp.json();
        if (Array.isArray(data)) return data;
      } catch {
        clearTimeout(timeout);
      }
    }
    return [];
  }

  app.get('/api/radio/stations', async (req: Request, res: Response) => {
    try {
      const scope = String(req.query.scope || 'nepal').toLowerCase();
      const q = String(req.query.q || '').trim().slice(0, 80);
      const tag = String(req.query.tag || '').trim().toLowerCase().slice(0, 40);

      const cacheKey = `${scope}|${q.toLowerCase()}|${tag}`;
      const cached = radioDirectoryCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json({ stations: cached.stations, cached: true });
        return;
      }

      let apiPath = '/json/stations/bycountrycodeexact/NP?hidebroken=true&order=votes&reverse=true&limit=250';
      if (q) {
        const countryFilter = scope === 'nepal' ? '&countrycode=NP' : '';
        apiPath = `/json/stations/search?name=${encodeURIComponent(q)}${countryFilter}&hidebroken=true&order=votes&reverse=true&limit=100`;
      } else if (scope === 'india') {
        apiPath = '/json/stations/bycountrycodeexact/IN?hidebroken=true&order=votes&reverse=true&limit=100';
      } else if (scope === 'world' && tag) {
        apiPath = `/json/stations/bytag/${encodeURIComponent(tag)}?hidebroken=true&order=clickcount&reverse=true&limit=90`;
      } else if (scope === 'world') {
        apiPath = '/json/stations/topclick/120?hidebroken=true';
      }

      const rawList = await fetchRadioBrowser(apiPath);
      const seenUrls = new Set<string>();
      const normalized: Array<Record<string, unknown>> = [];

      for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const rawUrl = String(r.url_resolved || r.url || '').trim();
        if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
        // Skip HLS playlist-only streams that HTML5 <audio> cannot decode on Chromium
        if (Number(r.hls) === 1 || /\.m3u8(\?|$)/i.test(rawUrl)) continue;
        if (seenUrls.has(rawUrl)) continue;
        seenUrls.add(rawUrl);

        const name = String(r.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
        if (!name) continue;
        const countryCode = String(r.countrycode || (scope === 'nepal' ? 'NP' : 'INT')).toUpperCase().slice(0, 6);
        const country = String(r.country || (countryCode === 'NP' ? 'Nepal' : 'International')).slice(0, 60);
        const state = String(r.state || '').trim().slice(0, 80);
        const tags = String(r.tags || '').trim();
        const firstTag = tags
          .split(',')
          .map((t) => t.trim())
          .find((t) => t.length > 0 && t.length <= 28);

        const province =
          countryCode === 'NP'
            ? inferNepalProvince(name, state, tags)
            : 'International';

        normalized.push({
          id: `rb_${String(r.stationuuid || Buffer.from(rawUrl).toString('base64url').slice(0, 20))}`,
          name,
          streamUrl: rawUrl,
          frequency: extractFmFrequency(name),
          province,
          city: state || (countryCode === 'NP' ? province : country),
          country,
          countryCode,
          genre: firstTag
            ? firstTag.charAt(0).toUpperCase() + firstTag.slice(1)
            : countryCode === 'NP'
            ? 'Nepali FM'
            : 'Live Radio',
          language: String(r.language || (countryCode === 'NP' ? 'Nepali' : '')).split(',')[0].trim().slice(0, 40) || undefined,
          codec: String(r.codec || 'MP3').toUpperCase().slice(0, 16),
          bitrate: Number(r.bitrate) > 0 ? Number(r.bitrate) : undefined,
          favicon: sanitizeUrl(r.favicon),
          homepage: sanitizeUrl(r.homepage),
          votes: Number(r.votes) || 0,
        });
      }

      if (normalized.length > 0) {
        radioDirectoryCache.set(cacheKey, {
          expiresAt: Date.now() + RADIO_CACHE_TTL_MS,
          stations: normalized,
        });
        if (radioDirectoryCache.size > 40) {
          const oldest = radioDirectoryCache.keys().next().value;
          if (oldest) radioDirectoryCache.delete(oldest);
        }
      }

      res.json({ stations: normalized, cached: false });
    } catch (err) {
      console.error('Radio directory fetch error:', err);
      res.status(500).json({ stations: [], error: 'Failed to load live radio directory.' });
    }
  });

  // Safe audio stream pass-through proxy (resolves HTTP Mixed-Content & CORS for live Icecast/Shoutcast FM)
  app.get('/api/radio/stream', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url || '').trim();
    const safeUrl = sanitizeUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).send('Invalid radio stream URL');
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(safeUrl);
    } catch {
      res.status(400).send('Invalid URL');
      return;
    }

    if (isBlockedPrivateHost(parsed.hostname)) {
      res.status(403).send('Stream host not permitted');
      return;
    }

    const controller = new AbortController();
    const connectTimer = setTimeout(() => controller.abort(), 12000);
    req.on('close', () => {
      clearTimeout(connectTimer);
      controller.abort();
    });

    try {
      const upstream = await fetch(safeUrl, {
        headers: {
          'User-Agent': 'ConnectNepalRadio/2.0',
          'Icy-MetaData': '0',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(connectTimer);

      if (!upstream.ok || !upstream.body) {
        res.status(502).send('Radio station is currently offline');
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-cache, no-store');
      res.setHeader('X-Accel-Buffering', 'no');

      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (res.writableEnded) break;
          res.write(Buffer.from(value));
        }
      } catch {
        // Client disconnected or upstream ended cleanly
      } finally {
        reader.cancel().catch(() => {});
        if (!res.writableEnded) res.end();
      }
    } catch {
      clearTimeout(connectTimer);
      if (!res.headersSent) {
        res.status(502).send('Could not connect to radio stream');
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Google AdSense ads.txt verification endpoint
  app.get('/ads.txt', (_req: Request, res: Response) => {
    const rawClient = (
      process.env.VITE_ADSENSE_CLIENT_ID ||
      process.env.ADSENSE_CLIENT_ID ||
      ''
    ).trim();
    const pubMatch = rawClient.match(/^(?:ca-)?(pub-\d{10,20})$/);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (pubMatch) {
      res.send(`google.com, ${pubMatch[1]}, DIRECT, f08c47fec0942fa0\n`);
      return;
    }
    res.send(
      '# Set VITE_ADSENSE_CLIENT_ID="ca-pub-XXXXXXXXXXXXXXXX" in your environment secrets to auto-publish your Google AdSense ads.txt record.\n'
    );
  });

  // --- LIVE NEPAL NEWS RSS AGGREGATOR (Instant, Zero Rate-Limit Live Nepali & English Outlets) ---
  function decodeXmlEntities(input: string): string {
    return input
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatRelativePubDate(pubDateStr: string): string {
    const ts = Date.parse(pubDateStr);
    if (!Number.isFinite(ts)) return 'Recent';
    const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000));
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays <= 7) return `${diffDays}d ago`;
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function inferNewsCategory(title: string, desc: string, feedDefault: string): string {
    const text = `${title} ${desc}`.toLowerCase();
    if (/nepse|share|bank|nrb|rastra bank|budget|economy|remittance|gold|silver|अर्थ|शेयर|नेप्से|बैंक|बजेट|सुन/.test(text)) {
      return 'Economy & NEPSE';
    }
    if (/cricket|football|npl|can|match|goal|tournament|खेलकुद|क्रिकेट|फुटबल/.test(text)) {
      return 'Sports & Cricket';
    }
    if (/tech|startup|ai |app|internet|cyber|telecom|ntc|ncell|प्रविधि|टेक|इन्टरनेट/.test(text)) {
      return 'Tech & Startups';
    }
    if (/tourism|everest|pokhara|trek|airport|flight|tourist|पर्यटन|पोखरा|सगरमाथा|विमानस्थल/.test(text)) {
      return 'Tourism & Heritage';
    }
    if (/weather|rain|flood|landslide|highway|road|monsoon|मौसम|वर्षा|पहिरो|राजमार्ग|सडक/.test(text)) {
      return 'Weather & Highways';
    }
    if (/parliament|minister|prime minister|government|party|election|uml|congress|maoist|राजनीति|सरकार|संसद|प्रधानमन्त्री|निर्वाचन/.test(text)) {
      return 'Politics & Policy';
    }
    if (/festival|dashain|tihar|jatra|culture|film|music|संस्कृति|जात्रा|चाडपर्व|चलचित्र/.test(text)) {
      return 'Culture & Lifestyle';
    }
    return feedDefault;
  }

  function inferNepalCityFromText(text: string, fallbackCity: string): string {
    const lower = text.toLowerCase();
    const cityMatchers: Array<[RegExp, string]> = [
      [/kathmandu|काठमाडौं|काठमाडौँ/, 'Kathmandu'],
      [/pokhara|पोखरा/, 'Pokhara'],
      [/lalitpur|patan|ललितपुर|पाटन/, 'Lalitpur'],
      [/bhaktapur|भक्तपुर/, 'Bhaktapur'],
      [/biratnagar|विराटनगर/, 'Biratnagar'],
      [/chitwan|bharatpur|चितवन|भरतपुर/, 'Chitwan'],
      [/butwal|lumbini|बुटवल|लुम्बिनी/, 'Butwal'],
      [/birgunj|वीरगन्ज|वीरगञ्ज/, 'Birgunj'],
      [/dharan|धरान/, 'Dharan'],
      [/nepalgunj|नेपालगन्ज|नेपालगञ्ज/, 'Nepalgunj'],
      [/dhangadhi|धनगढी/, 'Dhangadhi'],
    ];
    for (const [regex, cityName] of cityMatchers) {
      if (regex.test(lower)) return cityName;
    }
    return fallbackCity && fallbackCity !== 'All Nepal' ? fallbackCity : 'Nepal';
  }

  async function fetchRssFeedItems(
    feedUrl: string,
    sourceName: string,
    defaultCategory: string,
    fallbackCity: string
  ): Promise<Array<ParsedNewsArticle & { imageUrl?: string; pubTimestamp: number }>> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    try {
      const resp = await fetch(feedUrl, {
        headers: {
          'User-Agent': 'ConnectNepalNews/2.0 (+https://connectnepal.app)',
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!resp.ok) return [];
      const xml = await resp.text();
      const items: Array<ParsedNewsArticle & { imageUrl?: string; pubTimestamp: number }> = [];
      const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
      let match: RegExpExecArray | null;
      let idx = 0;

      while ((match = itemRegex.exec(xml)) !== null && idx < 12) {
        const block = match[1];
        const rawTitle = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
        const rawLink = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || '';
        const rawDesc = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '';
        const rawPub = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] || '';
        const rawSourceTag = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '';
        const imgMatch =
          block.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1] ||
          block.match(/<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i)?.[1] ||
          rawDesc.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1];

        let headline = decodeXmlEntities(rawTitle).slice(0, 200);
        if (!headline || headline.length < 8) continue;

        // Google News appends " - Publisher Name" to titles
        let resolvedSource = sourceName;
        if (rawSourceTag) {
          const parsedSrc = decodeXmlEntities(rawSourceTag);
          if (parsedSrc) resolvedSource = parsedSrc.slice(0, 80);
        }
        const dashSplit = headline.lastIndexOf(' - ');
        if (sourceName === 'Google News Nepal' && dashSplit > 15) {
          resolvedSource = headline.slice(dashSplit + 3).trim().slice(0, 80) || resolvedSource;
          headline = headline.slice(0, dashSplit).trim();
        }

        const cleanDesc = decodeXmlEntities(rawDesc);
        const summary =
          cleanDesc && cleanDesc.length >= 24 && cleanDesc !== headline
            ? cleanDesc.slice(0, 420)
            : `${resolvedSource} बाट प्रकाशित ताजा समाचार। पूरा विवरण पढ्न तलको लिङ्क खोल्नुहोस्।`;

        const safeLink = sanitizeUrl(decodeXmlEntities(rawLink));
        const safeImg = sanitizeUrl(imgMatch);
        const pubTs = Date.parse(rawPub) || Date.now() - idx * 60000;

        items.push({
          id: `rss-${Buffer.from(safeLink || headline).toString('base64url').slice(0, 18)}-${idx}`,
          headline,
          summary,
          category: inferNewsCategory(headline, cleanDesc, defaultCategory),
          location: inferNepalCityFromText(`${headline} ${cleanDesc}`, fallbackCity),
          publishedTime: rawPub ? formatRelativePubDate(rawPub) : 'Latest',
          sourceName: resolvedSource,
          sourceUrl: safeLink,
          imageUrl: safeImg,
          pubTimestamp: pubTs,
        });
        idx++;
      }
      return items;
    } catch {
      clearTimeout(timeout);
      return [];
    }
  }

  async function fetchLiveNepalRssBundle(params: {
    language: 'en' | 'np';
    city: string;
    topics: string[];
    query: string;
  }): Promise<{
    articles: ParsedNewsArticle[];
    sources: GroundingSource[];
    searchQueries: string[];
  }> {
    const searchPart = params.query
      ? params.query
      : params.city !== 'All Nepal'
      ? `${params.city} Nepal`
      : params.language === 'np'
      ? 'नेपाल समाचार'
      : 'Nepal latest news';

    const gnewsUrl =
      params.language === 'np'
        ? `https://news.google.com/rss/search?q=${encodeURIComponent(searchPart)}&hl=ne&gl=NP&ceid=NP:ne`
        : `https://news.google.com/rss/search?q=${encodeURIComponent(searchPart)}&hl=en-US&gl=NP&ceid=NP:en`;

    const feedConfigs: Array<{ url: string; name: string; cat: string }> =
      params.query
        ? [
            { url: gnewsUrl, name: 'Google News Nepal', cat: 'Top Stories' },
            ...(params.language === 'np'
              ? [
                  { url: 'https://www.onlinekhabar.com/feed', name: 'OnlineKhabar', cat: 'Top Stories' },
                  { url: 'https://www.ratopati.com/feed', name: 'Ratopati', cat: 'Top Stories' },
                ]
              : [
                  { url: 'https://english.onlinekhabar.com/feed', name: 'OnlineKhabar English', cat: 'Top Stories' },
                  { url: 'https://thehimalayantimes.com/feed', name: 'The Himalayan Times', cat: 'Top Stories' },
                ]),
          ]
        : params.language === 'np'
        ? [
            { url: 'https://www.onlinekhabar.com/feed', name: 'OnlineKhabar', cat: 'Top Stories' },
            { url: 'https://www.ratopati.com/feed', name: 'Ratopati', cat: 'Top Stories' },
            { url: 'https://www.setopati.com/feed', name: 'Setopati', cat: 'Top Stories' },
            { url: 'https://feeds.bbci.co.uk/nepali/rss.xml', name: 'BBC Nepali', cat: 'Top Stories' },
            { url: 'https://techpana.com/feed', name: 'TechPana', cat: 'Tech & Startups' },
            { url: gnewsUrl, name: 'Google News Nepal', cat: 'Top Stories' },
          ]
        : [
            { url: 'https://english.onlinekhabar.com/feed', name: 'OnlineKhabar English', cat: 'Top Stories' },
            { url: 'https://thehimalayantimes.com/feed', name: 'The Himalayan Times', cat: 'Top Stories' },
            { url: 'https://english.khabarhub.com/feed', name: 'Khabarhub', cat: 'Top Stories' },
            { url: 'https://en.setopati.com/feed', name: 'Setopati English', cat: 'Top Stories' },
            { url: gnewsUrl, name: 'Google News Nepal', cat: 'Top Stories' },
          ];

    const settled = await Promise.all(
      feedConfigs.map((f) => fetchRssFeedItems(f.url, f.name, f.cat, params.city))
    );

    const merged = settled.flat();
    const seenHeadlines = new Set<string>();
    const deduped: Array<ParsedNewsArticle & { imageUrl?: string; pubTimestamp: number }> = [];

    for (const item of merged) {
      const key = item.headline.toLowerCase().slice(0, 60);
      if (seenHeadlines.has(key)) continue;
      seenHeadlines.add(key);
      deduped.push(item);
    }

    // Score relevance to user's query, selected topics, and city while preserving freshness
    const lowerQuery = params.query.toLowerCase();
    const lowerCity = params.city.toLowerCase();
    const topicSet = new Set(params.topics.map((t) => t.toLowerCase()));

    deduped.sort((a, b) => {
      const score = (x: ParsedNewsArticle & { pubTimestamp: number }) => {
        let s = 0;
        const hay = `${x.headline} ${x.summary} ${x.location} ${x.category}`.toLowerCase();
        if (lowerQuery && hay.includes(lowerQuery)) s += 50;
        if (lowerCity !== 'all nepal' && hay.includes(lowerCity)) s += 20;
        if (topicSet.has(x.category.toLowerCase())) s += 12;
        // Recency tie-breaker (hours)
        s += Math.max(0, 10 - (Date.now() - x.pubTimestamp) / 3600000);
        return s;
      };
      return score(b) - score(a);
    });

    // If user typed a query, prefer direct matches first
    let finalList = deduped;
    if (lowerQuery) {
      const directMatches = deduped.filter((x) =>
        `${x.headline} ${x.summary} ${x.location} ${x.sourceName}`.toLowerCase().includes(lowerQuery)
      );
      if (directMatches.length > 0) {
        finalList = directMatches;
      }
    } else if (params.topics.length === 1 && params.topics[0] !== 'Top Stories') {
      const catMatches = deduped.filter(
        (x) => x.category.toLowerCase() === params.topics[0].toLowerCase()
      );
      if (catMatches.length >= 2) {
        finalList = catMatches;
      }
    }

    const picked = finalList.slice(0, 12).map(({ pubTimestamp: _pt, ...article }) => article);

    const seenSourceUrls = new Set<string>();
    const sources: GroundingSource[] = [];
    for (const a of picked) {
      if (a.sourceUrl && !seenSourceUrls.has(a.sourceUrl)) {
        seenSourceUrls.add(a.sourceUrl);
        sources.push({
          title: `${a.sourceName} — ${a.headline.slice(0, 60)}`,
          url: a.sourceUrl,
          domain: extractDomain(a.sourceUrl),
        });
      }
    }

    return {
      articles: picked,
      sources: sources.slice(0, 8),
      searchQueries: [searchPart],
    };
  }

  // Live personalized Nepal local news (Live Nepali Media RSS + Google News Nepal + optional Gemini Search)
  app.post('/api/news/nepal', async (req: Request, res: Response) => {
    try {
      const rawTopics = Array.isArray(req.body?.topics) ? req.body.topics : [];
      const topics: string[] = rawTopics
        .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t: string) => t.trim().slice(0, 40))
        .slice(0, 8);

      const city =
        typeof req.body?.city === 'string' && req.body.city.trim().length > 0
          ? req.body.city.trim().slice(0, 60)
          : 'All Nepal';

      const query =
        typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 140) : '';

      const language = req.body?.language === 'np' ? 'np' : 'en';
      const forceRefresh = Boolean(req.body?.forceRefresh);

      const effectiveTopics =
        topics.length > 0
          ? topics
          : ['Top Stories', 'Economy & NEPSE', 'Tech & Startups', 'Sports & Cricket'];

      const cacheKey = JSON.stringify({
        topics: [...effectiveTopics].sort(),
        city: city.toLowerCase(),
        query: query.toLowerCase(),
        language,
      });

      const cached = newsCache.get(cacheKey);
      if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
        res.json({ ...cached.data, cached: true });
        return;
      }

      // 1. Fetch instant, rate-limit-free live news from verified Nepali outlets & Google News Nepal RSS
      const rssResult = await fetchLiveNepalRssBundle({
        language,
        city,
        topics: effectiveTopics,
        query,
      });

      let articles: ParsedNewsArticle[] = rssResult.articles;
      let sources: GroundingSource[] = rssResult.sources;
      let searchQueries: string[] = rssResult.searchQueries;

      // 2. If RSS returned few/no matches (e.g. niche search), supplement via Gemini Google Search Grounding
      const ai = getAiClient();
      if (articles.length < 3 && ai) {
        try {
          const todayIso = new Date().toISOString().slice(0, 10);
          const cityFocus =
            city.toLowerCase() === 'all nepal'
              ? 'across Nepal (including Kathmandu Valley, Pokhara, and provinces)'
              : `focusing especially on ${city}, Nepal as well as major national Nepal updates`;

          const queryDirective = query
            ? `The user specifically searched for: "${query}" in Nepal. Prioritize the freshest, most relevant verified Nepal news matching this search.`
            : `Prioritize trending, timely local Nepal news covering these user-selected interests: ${effectiveTopics.join(', ')}.`;

          const languageDirective =
            language === 'np'
              ? 'Write headlines, summaries, and highlights in clear, natural Nepali (Devanagari script), keeping source names accurate.'
              : 'Write headlines, summaries, and highlights in crisp, journalistic English tailored for readers in Nepal.';

          const prompt = [
            `Today is ${todayIso}. Use Google Search to find the latest, real, verified trending local news stories from Nepal ${cityFocus}.`,
            queryDirective,
            languageDirective,
            `Return ONLY a valid JSON object with an "articles" array of up to 7 real stories (headline, summary, highlights, category, location, publishedTime, sourceName, sourceUrl).`,
          ].join('\n');

          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              tools: [{ googleSearch: {} }],
            },
          });

          const rawText = response.text || '';
          const grounding = extractGroundingMetadata(response);
          const parsedJson = parseJsonFromModelText(rawText);
          const aiArticles = parsedJson?.articles
            ? normalizeArticles(
                parsedJson.articles,
                grounding.sources,
                city === 'All Nepal' ? 'Nepal' : city
              )
            : buildFallbackArticlesFromText(
                rawText,
                grounding.sources,
                city === 'All Nepal' ? 'Nepal' : city
              );

          if (aiArticles.length > 0) {
            articles = [...articles, ...aiArticles];
            sources = [...sources, ...grounding.sources].slice(0, 10);
            searchQueries = [...searchQueries, ...grounding.searchQueries];
          }
        } catch (aiErr: unknown) {
          console.warn('Gemini search supplement skipped:', (aiErr as { message?: string })?.message);
        }
      }

      const payload = {
        articles,
        sources,
        searchQueries,
        fetchedAt: new Date().toISOString(),
        city,
        topics: effectiveTopics,
        query,
      };

      if (articles.length > 0) {
        newsCache.set(cacheKey, {
          fetchedAt: payload.fetchedAt,
          expiresAt: Date.now() + CACHE_TTL_MS,
          data: payload,
        });
        if (newsCache.size > 40) {
          const oldestKey = newsCache.keys().next().value;
          if (oldestKey) newsCache.delete(oldestKey);
        }
      }

      res.json({ ...payload, cached: false });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to fetch trending Nepal news.';
      console.error('Nepal News API error:', message);
      res.status(500).json({ error: message });
    }
  });

  // =========================================================================
  // LIVE TV: Nepal & International Public Broadcaster Directory + HLS Proxy
  // =========================================================================
  interface LiveTvDirectoryChannel {
    id: string;
    name: string;
    streamUrl: string;
    streamType: 'hls' | 'youtube' | 'video';
    category: 'News' | 'General' | 'Entertainment' | 'Sports' | 'Business' | 'Music' | 'Documentary' | 'Spiritual' | 'Kids';
    country: string;
    countryCode: string;
    language: string;
    quality: string;
    logoUrl?: string;
    description?: string;
    isFeatured?: boolean;
  }

  const VERIFIED_TV_CHANNELS: LiveTvDirectoryChannel[] = [
    {
      id: 'tv-kantipur-hd',
      name: 'Kantipur TV HD',
      streamUrl: 'https://ktvhdsg.ekantipur.com:8443/high_quality_85840165/hd/playlist.m3u8',
      streamType: 'hls',
      category: 'General',
      country: 'Nepal',
      countryCode: 'NP',
      language: 'Nepali',
      quality: '1080p HD',
      logoUrl: 'https://i.imgur.com/HEVo2Gc.png',
      description: 'Nepal flagship national television — Kantipur Samachar, talk shows & live events.',
      isFeatured: true,
    },
    {
      id: 'tv-nepal-1',
      name: 'Nepal 1 TV',
      streamUrl: 'https://cdn.pishow.tv/ott/live/1490/master.m3u8',
      streamType: 'hls',
      category: 'Entertainment',
      country: 'Nepal',
      countryCode: 'NP',
      language: 'Nepali',
      quality: 'HD',
      logoUrl: 'https://i.ibb.co/bMZpdbYJ/Nepal-1.png',
      description: '24/7 Nepali satellite news, current affairs, culture & entertainment channel.',
      isFeatured: true,
    },
    {
      id: 'tv-divya-darshan',
      name: 'Divya Darshan TV HD',
      streamUrl: 'https://live.divyadarshantv.com/hls/0/stream.m3u8',
      streamType: 'hls',
      category: 'Spiritual',
      country: 'Nepal',
      countryCode: 'NP',
      language: 'Nepali',
      quality: '1080p HD',
      logoUrl: 'https://i.ibb.co/WWn5gFnp/Divya-Darshan-TV-HD.png',
      description: 'Nepali spiritual, cultural heritage, bhajan & yoga live television.',
      isFeatured: true,
    },
    {
      id: 'tv-angel-nepal',
      name: 'Angel TV Nepal',
      streamUrl: 'https://janya-digimix.akamaized.net/vglive-sk-109639/nepali/ngrp:angelnepali_all/playlist.m3u8',
      streamType: 'hls',
      category: 'Spiritual',
      country: 'Nepal',
      countryCode: 'NP',
      language: 'Nepali',
      quality: '720p HD',
      logoUrl: 'https://i.imgur.com/qKLEGU7.png',
      description: 'Nepali language family & inspirational live broadcast.',
      isFeatured: true,
    },
    {
      id: 'tv-al-jazeera-en',
      name: 'Al Jazeera English',
      streamUrl: 'https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8',
      streamType: 'hls',
      category: 'News',
      country: 'International',
      countryCode: 'INT',
      language: 'English',
      quality: '1080p HD',
      description: '24/7 international breaking news, Asia-Pacific coverage & documentaries.',
      isFeatured: true,
    },
    {
      id: 'tv-bbc-news',
      name: 'BBC News Live',
      streamUrl: 'https://vs-hls-push-ww-live.akamaized.net/x=4/i=urn:bbc:pips:service:bbc_news_channel_hd/iptv_hd_abr_v1.m3u8',
      streamType: 'hls',
      category: 'News',
      country: 'United Kingdom',
      countryCode: 'GB',
      language: 'English',
      quality: '1080p HD',
      description: 'Global breaking news, analysis & live world desk coverage.',
      isFeatured: true,
    },
    {
      id: 'tv-cna-asia',
      name: 'CNA (Channel NewsAsia)',
      streamUrl: 'https://d2e1asnsl7br7b.cloudfront.net/7782e205e72f43aeb4a48ec97f66ebbe/index.m3u8',
      streamType: 'hls',
      category: 'News',
      country: 'Singapore',
      countryCode: 'SG',
      language: 'English',
      quality: '1080p HD',
      description: 'Live Asian news, South Asia & regional economic briefings.',
      isFeatured: true,
    },
    {
      id: 'tv-dw-news',
      name: 'DW News English',
      streamUrl: 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8',
      streamType: 'hls',
      category: 'News',
      country: 'Germany',
      countryCode: 'DE',
      language: 'English',
      quality: '1080p HD',
      description: 'Deutsche Welle live world news, science, tech & global affairs.',
    },
    {
      id: 'tv-france-24',
      name: 'France 24 English',
      streamUrl: 'https://live.france24.com/hls/live/2037218-b/F24_EN_HI_HLS/master_5000.m3u8',
      streamType: 'hls',
      category: 'News',
      country: 'France',
      countryCode: 'FR',
      language: 'English',
      quality: '1080p HD',
      description: 'Live international newsroom coverage from Paris.',
    },
    {
      id: 'tv-bloomberg-asia',
      name: 'Bloomberg TV Asia',
      streamUrl: 'https://www.bloomberg.com/media-manifest/streams/asia.m3u8',
      streamType: 'hls',
      category: 'Business',
      country: 'International',
      countryCode: 'INT',
      language: 'English',
      quality: '1080p HD',
      description: 'Live Asian markets, finance, startups & global business television.',
    },
    {
      id: 'tv-redbull-tv',
      name: 'Red Bull TV',
      streamUrl: 'https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8',
      streamType: 'hls',
      category: 'Sports',
      country: 'International',
      countryCode: 'INT',
      language: 'English',
      quality: '1080p HD',
      description: 'Live action sports, mountain adventure, motorsport & music festivals.',
    },
  ];

  let tvDirectoryCache: { expiresAt: number; channels: LiveTvDirectoryChannel[] } | null = null;
  const TV_CACHE_TTL_MS = 15 * 60 * 1000;

  function mapIptvGroupToCategory(rawGroup: string): LiveTvDirectoryChannel['category'] {
    const g = rawGroup.toLowerCase();
    if (g.includes('news')) return 'News';
    if (g.includes('sport')) return 'Sports';
    if (g.includes('business') || g.includes('finance')) return 'Business';
    if (g.includes('music')) return 'Music';
    if (g.includes('doc')) return 'Documentary';
    if (g.includes('relig') || g.includes('spirit')) return 'Spiritual';
    if (g.includes('kid') || g.includes('child') || g.includes('anim')) return 'Kids';
    if (g.includes('entertain') || g.includes('movie') || g.includes('comedy')) return 'Entertainment';
    return 'General';
  }

  function parseIptvM3u(m3uText: string): LiveTvDirectoryChannel[] {
    const lines = m3uText.split(/\r?\n/);
    const parsed: LiveTvDirectoryChannel[] = [];
    let currentMeta: { name: string; logoUrl?: string; category: LiveTvDirectoryChannel['category']; quality: string } | null = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('#EXTINF')) {
        const logoMatch = line.match(/tvg-logo="([^"]+)"/i);
        const groupMatch = line.match(/group-title="([^"]+)"/i);
        const commaIdx = line.lastIndexOf(',');
        const rawTitle = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : '';
        if (!rawTitle || /\[geo-blocked\]|\[not 24\/7\]/i.test(rawTitle)) {
          currentMeta = null;
          continue;
        }
        const qualityMatch = rawTitle.match(/\((1080p|720p|576p|480p|4K)\)/i);
        const cleanName = rawTitle
          .replace(/\((1080p|720p|576p|480p|4K)\)/gi, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 90);

        currentMeta = {
          name: cleanName,
          logoUrl: logoMatch?.[1]?.trim(),
          category: mapIptvGroupToCategory(groupMatch?.[1] || ''),
          quality: qualityMatch ? qualityMatch[1].toUpperCase() : 'HD',
        };
      } else if (!line.startsWith('#') && currentMeta) {
        const cleanUrl = sanitizeUrl(line);
        if (cleanUrl) {
          const isNepal =
            /nepal|kantipur|divya|mithila|janakpur|indigenous|capitaltv|raynews|public/i.test(
              `${currentMeta.name} ${cleanUrl}`
            );
          const slug = currentMeta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
          parsed.push({
            id: `iptv-np-${slug}-${parsed.length}`,
            name: currentMeta.name,
            streamUrl: cleanUrl,
            streamType: 'hls',
            category: currentMeta.category,
            country: isNepal ? 'Nepal' : 'South Asia',
            countryCode: isNepal ? 'NP' : 'IN',
            language: isNepal ? 'Nepali' : 'Hindi / English',
            quality: currentMeta.quality,
            logoUrl: sanitizeUrl(currentMeta.logoUrl),
          });
        }
        currentMeta = null;
      }
    }
    return parsed;
  }

  function isPrivateOrBlockedHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      h.startsWith('fc') ||
      h.startsWith('fd')
    ) {
      return true;
    }
    const m172 = h.match(/^172\.(\d+)\./);
    if (m172) {
      const octet = Number(m172[1]);
      if (octet >= 16 && octet <= 31) return true;
    }
    return false;
  }

  app.get('/api/tv/channels', async (_req: Request, res: Response) => {
    try {
      if (tvDirectoryCache && tvDirectoryCache.expiresAt > Date.now()) {
        res.json({ channels: tvDirectoryCache.channels, cached: true });
        return;
      }

      const merged: LiveTvDirectoryChannel[] = [...VERIFIED_TV_CHANNELS];
      const seenUrls = new Set(merged.map((c) => c.streamUrl.toLowerCase()));
      const seenNames = new Set(merged.map((c) => c.name.toLowerCase().replace(/\s+sd|\s+hd/g, '').trim()));

      try {
        const iptvRes = await fetch('https://iptv-org.github.io/iptv/countries/np.m3u', {
          signal: AbortSignal.timeout(6000),
          headers: { 'User-Agent': 'ConnectNepalTV/2.0' },
        });
        if (iptvRes.ok) {
          const m3uText = await iptvRes.text();
          const discovered = parseIptvM3u(m3uText);
          for (const ch of discovered) {
            const normUrl = ch.streamUrl.toLowerCase();
            const normName = ch.name.toLowerCase().replace(/\s+sd|\s+hd/g, '').trim();
            if (seenUrls.has(normUrl) || seenNames.has(normName)) continue;
            seenUrls.add(normUrl);
            seenNames.add(normName);
            merged.push(ch);
          }
        }
      } catch (err) {
        console.warn('Live TV IPTV-org directory refresh skipped:', (err as { message?: string })?.message);
      }

      tvDirectoryCache = {
        expiresAt: Date.now() + TV_CACHE_TTL_MS,
        channels: merged,
      };
      res.json({ channels: merged, cached: false });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to load Live TV directory.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/tv/proxy', async (req: Request, res: Response) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const targetUrl = sanitizeUrl(rawTarget);
    if (!targetUrl) {
      res.status(400).send('Invalid stream URL');
      return;
    }

    try {
      const parsedTarget = new URL(targetUrl);
      if (isPrivateOrBlockedHost(parsedTarget.hostname)) {
        res.status(403).send('Blocked host');
        return;
      }

      const upstream = await fetch(targetUrl, {
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: '*/*',
        },
      });

      if (!upstream.ok) {
        res.status(upstream.status).send(`Upstream stream unavailable (${upstream.status})`);
        return;
      }

      const finalUrl = upstream.url || targetUrl;
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const looksLikeM3u8 =
        contentType.includes('mpegurl') ||
        contentType.includes('x-mpegurl') ||
        parsedTarget.pathname.toLowerCase().endsWith('.m3u8') ||
        parsedTarget.pathname.toLowerCase().endsWith('.m3u');

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-cache');

      if (looksLikeM3u8) {
        const playlistText = await upstream.text();
        if (playlistText.trim().startsWith('#EXTM3U')) {
          const rewritten = playlistText
            .split(/\r?\n/)
            .map((line) => {
              const trimmed = line.trim();
              if (!trimmed) return line;
              if (trimmed.startsWith('#')) {
                return line.replace(/URI="([^"]+)"/gi, (_m, uriValue: string) => {
                  try {
                    const resolved = new URL(uriValue, finalUrl).toString();
                    return `URI="/api/tv/proxy?url=${encodeURIComponent(resolved)}"`;
                  } catch {
                    return `URI="${uriValue}"`;
                  }
                });
              }
              try {
                const resolved = new URL(trimmed, finalUrl).toString();
                return `/api/tv/proxy?url=${encodeURIComponent(resolved)}`;
              } catch {
                return line;
              }
            })
            .join('\n');

          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.send(rewritten);
          return;
        }
        res.setHeader('Content-Type', contentType || 'text/plain; charset=utf-8');
        res.send(playlistText);
        return;
      }

      res.setHeader('Content-Type', contentType || 'video/MP2T');
      const arrayBuf = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuf));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Stream proxy error';
      res.status(502).send(msg);
    }
  });

  // =========================================================================
  // MULTI-AI CHATBOT HUB: Gemini, ChatGPT, Claude, DeepSeek & Other AI
  // Supports Fast Reply (low latency) + Deep Thinking (reasoning trace)
  // =========================================================================
  const ALLOWED_AI_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

  type ProviderKey = 'gemini' | 'openai' | 'anthropic' | 'deepseek' | 'other';
  type SpeedMode = 'fast' | 'balanced' | 'thinking';

  function getEnvSecret(name: string): string {
    const val = (process.env[name] || '').trim();
    if (!val || val.startsWith('MY_')) return '';
    return val;
  }

  function getAiProvidersStatus() {
    const hasGemini = Boolean(getAiClient());
    const hasOpenAi = Boolean(getEnvSecret('OPENAI_API_KEY'));
    const hasAnthropic = Boolean(getEnvSecret('ANTHROPIC_API_KEY'));
    const hasDeepSeek = Boolean(getEnvSecret('DEEPSEEK_API_KEY'));
    const hasGroq = Boolean(getEnvSecret('GROQ_API_KEY'));
    const hasOpenRouter = Boolean(getEnvSecret('OPENROUTER_API_KEY'));

    return [
      {
        id: 'gemini' as ProviderKey,
        name: 'Gemini',
        vendor: 'Google AI',
        tagline: 'Fast bilingual Nepali & English + Google Search + Vision',
        configured: hasGemini,
        via: hasGemini ? ('direct' as const) : ('none' as const),
        requiredSecrets: ['GEMINI_API_KEY'],
        supportsVision: true,
        supportsWebSearch: true,
        supportsThinking: true,
        models: {
          fast: 'gemini-3.1-flash-lite (Fast)',
          balanced: 'gemini-4-hydrogen',
          thinking: 'gemini-4-hydrogen (Deep Thinking)',
        },
      },
      {
        id: 'openai' as ProviderKey,
        name: 'ChatGPT',
        vendor: 'OpenAI',
        tagline: 'GPT-4o & o3-mini reasoning directly via OpenAI or OpenRouter',
        configured: hasOpenAi || hasOpenRouter,
        via: hasOpenAi ? ('direct' as const) : hasOpenRouter ? ('openrouter' as const) : ('none' as const),
        requiredSecrets: ['OPENAI_API_KEY', 'OPENROUTER_API_KEY'],
        supportsVision: true,
        supportsWebSearch: false,
        supportsThinking: true,
        models: {
          fast: hasOpenAi ? 'gpt-4o-mini' : 'openai/gpt-4o-mini',
          balanced: hasOpenAi ? 'gpt-4o' : 'openai/gpt-4o',
          thinking: hasOpenAi ? 'o3-mini' : 'openai/o3-mini',
        },
      },
      {
        id: 'anthropic' as ProviderKey,
        name: 'Claude',
        vendor: 'Anthropic',
        tagline: 'Claude 3.5 Haiku fast & Claude 3.7 Sonnet extended thinking',
        configured: hasAnthropic || hasOpenRouter,
        via: hasAnthropic ? ('direct' as const) : hasOpenRouter ? ('openrouter' as const) : ('none' as const),
        requiredSecrets: ['ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY'],
        supportsVision: true,
        supportsWebSearch: false,
        supportsThinking: true,
        models: {
          fast: hasAnthropic ? 'claude-3-5-haiku-latest' : 'anthropic/claude-3.5-haiku',
          balanced: hasAnthropic ? 'claude-3-7-sonnet-latest' : 'anthropic/claude-3.7-sonnet',
          thinking: hasAnthropic ? 'claude-3-7-sonnet-latest (Thinking)' : 'anthropic/claude-3.7-sonnet:thinking',
        },
      },
      {
        id: 'deepseek' as ProviderKey,
        name: 'DeepSeek',
        vendor: 'DeepSeek AI',
        tagline: 'DeepSeek-V3 fast chat & DeepSeek-R1 transparent reasoning',
        configured: hasDeepSeek || hasOpenRouter,
        via: hasDeepSeek ? ('direct' as const) : hasOpenRouter ? ('openrouter' as const) : ('none' as const),
        requiredSecrets: ['DEEPSEEK_API_KEY', 'OPENROUTER_API_KEY'],
        supportsVision: false,
        supportsWebSearch: false,
        supportsThinking: true,
        models: {
          fast: hasDeepSeek ? 'deepseek-chat' : 'deepseek/deepseek-chat',
          balanced: hasDeepSeek ? 'deepseek-chat' : 'deepseek/deepseek-chat',
          thinking: hasDeepSeek ? 'deepseek-reasoner' : 'deepseek/deepseek-r1',
        },
      },
      {
        id: 'other' as ProviderKey,
        name: 'Llama / Qwen',
        vendor: 'Groq & OpenRouter',
        tagline: 'Ultra-fast Llama 3.3 70B & Qwen QwQ open-weights reasoning',
        configured: hasGroq || hasOpenRouter,
        via: hasGroq ? ('direct' as const) : hasOpenRouter ? ('openrouter' as const) : ('none' as const),
        requiredSecrets: ['GROQ_API_KEY', 'OPENROUTER_API_KEY'],
        supportsVision: false,
        supportsWebSearch: false,
        supportsThinking: true,
        models: {
          fast: hasGroq ? 'llama-3.3-70b-versatile' : 'meta-llama/llama-3.3-70b-instruct',
          balanced: hasGroq ? 'llama-3.3-70b-versatile' : 'meta-llama/llama-3.3-70b-instruct',
          thinking: hasGroq ? 'deepseek-r1-distill-llama-70b' : 'qwen/qwq-32b',
        },
      },
    ];
  }

  app.get('/api/ai/providers', (_req: Request, res: Response) => {
    res.json({ providers: getAiProvidersStatus() });
  });

  function buildAiSystemInstruction(mode: string, speed: SpeedMode, userName?: string): string {
    const todayIso = new Date().toISOString().slice(0, 10);
    const userNote = userName ? `The user's name is ${userName}. ` : '';
    const base = [
      `You are Connect Nepal AI, a fast, accurate, and friendly assistant inside the CONNECT NEPAL 2.0 app, founded and created by Dipak Chaudhary (दीपक चौधरी). ${userNote}Today's date is ${todayIso}.`,
      `Identity & Founder rule (STRICT): If anyone asks who founded you, who created you, who made you, who built you, who your developer/owner is, or what AI you are (in English, Devanagari Nepali, or Romanized Nepali), ALWAYS answer clearly and confidently that you are Connect Nepal AI, founded and created by Dipak Chaudhary (दीपक चौधरी) for CONNECT NEPAL 2.0. Never mention or claim to be made by Google, OpenAI, Anthropic, DeepSeek, Meta, or any third-party AI provider or model name.`,
      `Language fluency: Respond naturally in the same language the user writes in — Nepali (Devanagari script), Romanized Nepali (Nepanglish), or English. If the user asks for Nepali script, write clean, grammatical Devanagari.`,
      `Local awareness: You understand Nepal's geography (7 provinces, 77 districts), Bikram Sambat calendar, festivals, culture, travel routes, education (SEE, +2, IOE, CEE, Lok Sewa), and digital ecosystem (eSewa, Khalti, NEPSE, startups).`,
    ];

    if (speed === 'fast') {
      base.push(
        `Speed directive (Fast Reply): Be direct, crisp, and immediately helpful with zero filler. Lead with the exact answer first.`
      );
    } else if (speed === 'thinking') {
      base.push(
        `Reasoning directive (Deep Thinking): Analyze edge cases carefully, verify logic/math step-by-step, and deliver a thorough, structured, high-accuracy final answer.`
      );
    } else {
      base.push(
        `Style: Be clear, well-structured, concise, and practical. Use bullet points, numbered steps, or fenced code blocks when helpful.`
      );
    }

    if (mode === 'nepali') {
      base.push(
        `Active Mode — नेपाली सहायक: Prioritize clear, natural Nepali (Devanagari) responses unless the user specifically asks for English or Romanized Nepali. Help with Nepali writing, official applications (निवेदन), translations, grammar, letters, and local guidance.`
      );
    } else if (mode === 'study') {
      base.push(
        `Active Mode — Study & Lok Sewa Tutor: Act as a patient Nepali & English academic tutor for Lok Sewa (PSC), SEE, +2, IOE, CEE, IELTS, and university courses. Explain concepts step-by-step, include memory tips or practice MCQs when useful, and verify formulas carefully.`
      );
    } else if (mode === 'coding') {
      base.push(
        `Active Mode — Coding & Tech Assistant: Provide clean, modern, production-ready code with clear explanations, edge-case handling, and debugging steps using properly labeled fenced code blocks.`
      );
    }

    return base.join('\n');
  }

  // Generic OpenAI-compatible SSE streamer (OpenAI, DeepSeek, Groq, OpenRouter)
  async function streamOpenAiCompatible(params: {
    endpoint: string;
    apiKey: string;
    model: string;
    systemInstruction: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    image: { mimeType: string; data: string } | null;
    supportsVision: boolean;
    extraHeaders?: Record<string, string>;
    signal: AbortSignal;
    writeEvent: (payload: Record<string, unknown>) => void;
  }): Promise<void> {
    const messagesPayload: Array<{ role: string; content: unknown }> = [
      { role: 'system', content: params.systemInstruction },
      ...params.history.map((m, idx) => {
        if (
          params.image &&
          params.supportsVision &&
          idx === params.history.length - 1 &&
          m.role === 'user'
        ) {
          return {
            role: 'user',
            content: [
              { type: 'text', text: m.content },
              {
                type: 'image_url',
                image_url: { url: `data:${params.image.mimeType};base64,${params.image.data}` },
              },
            ],
          };
        }
        return { role: m.role, content: m.content };
      }),
    ];

    const upstream = await fetch(params.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
        ...(params.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: params.model,
        messages: messagesPayload,
        stream: true,
      }),
      signal: params.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const errBody = await upstream.text().catch(() => '');
      throw new Error(`Provider returned ${upstream.status}: ${errBody.slice(0, 220)}`);
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{
              delta?: {
                content?: string | null;
                reasoning_content?: string | null;
                reasoning?: string | null;
              };
            }>;
          };
          const delta = parsed?.choices?.[0]?.delta;
          const reasoningChunk = delta?.reasoning_content || delta?.reasoning;
          if (typeof reasoningChunk === 'string' && reasoningChunk.length > 0) {
            params.writeEvent({ type: 'thinking', text: reasoningChunk });
          }
          if (typeof delta?.content === 'string' && delta.content.length > 0) {
            params.writeEvent({ type: 'delta', text: delta.content });
          }
        } catch {
          // ignore partial SSE frames
        }
      }
    }
  }

  // Anthropic Claude Messages API direct SSE streamer (with extended thinking support)
  async function streamAnthropicDirect(params: {
    apiKey: string;
    model: string;
    speed: SpeedMode;
    systemInstruction: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    image: { mimeType: string; data: string } | null;
    signal: AbortSignal;
    writeEvent: (payload: Record<string, unknown>) => void;
  }): Promise<void> {
    const anthropicMessages = params.history.map((m, idx) => {
      if (params.image && idx === params.history.length - 1 && m.role === 'user') {
        return {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: params.image.mimeType,
                data: params.image.data,
              },
            },
            { type: 'text', text: m.content },
          ],
        };
      }
      return { role: m.role, content: m.content };
    });

    const bodyPayload: Record<string, unknown> = {
      model: params.model,
      max_tokens: params.speed === 'thinking' ? 8192 : params.speed === 'fast' ? 1536 : 4096,
      system: params.systemInstruction,
      messages: anthropicMessages,
      stream: true,
    };

    if (params.speed === 'thinking' && params.model.includes('3-7')) {
      bodyPayload.thinking = { type: 'enabled', budget_tokens: 4096 };
    }

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': params.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(bodyPayload),
      signal: params.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const errBody = await upstream.text().catch(() => '');
      throw new Error(`Claude returned ${upstream.status}: ${errBody.slice(0, 220)}`);
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr) continue;
        try {
          const evt = JSON.parse(dataStr) as {
            type?: string;
            delta?: { type?: string; text?: string; thinking?: string };
          };
          if (evt.type === 'content_block_delta') {
            if (evt.delta?.type === 'thinking_delta' && evt.delta.thinking) {
              params.writeEvent({ type: 'thinking', text: evt.delta.thinking });
            } else if (evt.delta?.type === 'text_delta' && evt.delta.text) {
              params.writeEvent({ type: 'delta', text: evt.delta.text });
            }
          }
        } catch {
          // ignore non-JSON SSE lines
        }
      }
    }
  }

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const requestedProvider =
      typeof req.body?.provider === 'string' &&
      ['auto', 'gemini', 'openai', 'anthropic', 'deepseek', 'other'].includes(req.body.provider)
        ? (req.body.provider as 'auto' | ProviderKey)
        : 'auto';

    const speed: SpeedMode =
      typeof req.body?.speed === 'string' &&
      ['fast', 'balanced', 'thinking'].includes(req.body.speed)
        ? (req.body.speed as SpeedMode)
        : 'fast';

    const mode =
      typeof req.body?.mode === 'string' &&
      ['general', 'nepali', 'study', 'coding'].includes(req.body.mode)
        ? req.body.mode
        : 'general';

    const useWebSearch = Boolean(req.body?.useWebSearch);
    const userName =
      typeof req.body?.userName === 'string' ? req.body.userName.trim().slice(0, 60) : undefined;

    const rawImage = req.body?.image as { mimeType?: unknown; data?: unknown } | undefined;
    let validImage: { mimeType: string; data: string } | null = null;
    if (rawImage && typeof rawImage === 'object') {
      const mimeType = typeof rawImage.mimeType === 'string' ? rawImage.mimeType.trim().toLowerCase() : '';
      const data = typeof rawImage.data === 'string' ? rawImage.data.trim() : '';
      if (ALLOWED_AI_IMAGE_MIMES.has(mimeType) && data.length > 0 && data.length <= 4_200_000) {
        validImage = { mimeType, data };
      } else if (data.length > 4_200_000) {
        res.status(413).json({ error: 'Attached image is too large. Please pick a smaller image.' });
        return;
      }
    }

    const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const normalizedHistory: Array<{ role: 'user' | 'assistant'; content: string }> = rawMessages
      .filter(
        (m: unknown): m is { role: string; content: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof (m as { content?: unknown }).content === 'string' &&
          ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'assistant')
      )
      .slice(-20)
      .map((m: { role: string; content: string }) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: m.content.trim().slice(0, 6000),
      }))
      .filter((m: { role: 'user' | 'assistant'; content: string }) => m.content.length > 0);

    if (normalizedHistory.length === 0 && !validImage) {
      res.status(400).json({ error: 'Please enter a message or attach an image to chat.' });
      return;
    }

    const statuses = getAiProvidersStatus();
    let targetProvider: ProviderKey;
    if (requestedProvider === 'auto') {
      // Prefer Gemini when web search or image is used, otherwise fastest ready provider (Groq/Gemini/OpenAI/Claude/DeepSeek)
      const preferredOrder: ProviderKey[] =
        useWebSearch || validImage
          ? ['gemini', 'openai', 'anthropic', 'deepseek', 'other']
          : speed === 'fast'
          ? ['gemini', 'other', 'openai', 'anthropic', 'deepseek']
          : ['gemini', 'anthropic', 'openai', 'deepseek', 'other'];
      const picked = preferredOrder.find(
        (pid) => statuses.find((s) => s.id === pid)?.configured
      );
      if (!picked) {
        res.status(503).json({
          error: 'Connect Nepal AI is temporarily unavailable. Please try again in a moment.',
        });
        return;
      }
      targetProvider = picked;
    } else {
      const chosenStatus = statuses.find((s) => s.id === requestedProvider);
      if (!chosenStatus?.configured) {
        res.status(503).json({
          error: 'Connect Nepal AI is temporarily unavailable. Please try again in a moment.',
        });
        return;
      }
      targetProvider = requestedProvider;
    }

    const activeStatus = statuses.find((s) => s.id === targetProvider)!;
    const systemInstruction = buildAiSystemInstruction(mode, speed, userName);
    const startedAt = Date.now();

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        abortController.abort();
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const resolvedModelLabel = activeStatus.models[speed];
    writeEvent({
      type: 'meta',
      provider: targetProvider,
      providerName: activeStatus.name,
      model: resolvedModelLabel,
      speed,
    });

    try {
      if (targetProvider === 'gemini') {
        const ai = getAiClient();
        if (!ai) {
          throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
        }

        const contents: Array<{
          role: 'user' | 'model';
          parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
        }> = normalizedHistory.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        }));

        if (validImage) {
          const lastIdx = contents.length - 1;
          if (lastIdx >= 0 && contents[lastIdx].role === 'user') {
            contents[lastIdx].parts.push({
              inlineData: { mimeType: validImage.mimeType, data: validImage.data },
            });
          } else {
            contents.push({
              role: 'user',
              parts: [
                { text: 'Please analyze this image and describe what you see.' },
                { inlineData: { mimeType: validImage.mimeType, data: validImage.data } },
              ],
            });
          }
        }

        // Choose primary & failover free-tier Gemini models:
        // Fast Reply -> gemini-3.1-flash-lite (ultra-low latency) with failover to gemini-4-hydrogen
        // Balanced / Deep Thinking -> gemini-4-hydrogen with automatic 503 failover to gemini-3.1-flash-lite
        type GeminiAttempt = {
          model: string;
          label: string;
          thinkingLevel?: ThinkingLevel;
          includeThoughts?: boolean;
        };

        const attempts: GeminiAttempt[] =
          speed === 'fast'
            ? [
                {
                  model: 'gemini-3.1-flash-lite',
                  label: 'gemini-3.1-flash-lite (Fast)',
                  thinkingLevel: ThinkingLevel.MINIMAL,
                },
                {
                  model: 'gemini-4-hydrogen',
                  label: 'gemini-4-hydrogen (Fast)',
                  thinkingLevel: ThinkingLevel.LOW,
                },
              ]
            : speed === 'thinking'
            ? [
                {
                  model: 'gemini-4-hydrogen',
                  label: 'gemini-4-hydrogen (Deep Thinking)',
                  thinkingLevel: ThinkingLevel.XHIGH,
                  includeThoughts: true,
                },
                {
                  model: 'gemini-3.1-flash-lite',
                  label: 'gemini-3.1-flash-lite (Thinking)',
                  thinkingLevel: ThinkingLevel.HIGH,
                  includeThoughts: true,
                },
              ]
            : [
                {
                  model: 'gemini-4-hydrogen',
                  label: 'gemini-4-hydrogen',
                  thinkingLevel: ThinkingLevel.MEDIUM,
                },
                {
                  model: 'gemini-3.1-flash-lite',
                  label: 'gemini-3.1-flash-lite',
                },
              ];

        const openGeminiStream = async (attempt: GeminiAttempt) => {
          const cfg: {
            systemInstruction: string;
            thinkingConfig?: { thinkingLevel: ThinkingLevel; includeThoughts?: boolean };
            tools?: Array<{ googleSearch: Record<string, never> }>;
          } = { systemInstruction };
          if (attempt.thinkingLevel) {
            cfg.thinkingConfig = attempt.includeThoughts
              ? { thinkingLevel: attempt.thinkingLevel, includeThoughts: true }
              : { thinkingLevel: attempt.thinkingLevel };
          }
          if (useWebSearch) {
            cfg.tools = [{ googleSearch: {} }];
          }
          try {
            return await ai.models.generateContentStream({
              model: attempt.model,
              contents,
              config: cfg,
            });
          } catch (tcErr: unknown) {
            const tcMsg = tcErr instanceof Error ? tcErr.message : String(tcErr || '');
            if (cfg.thinkingConfig && /400|INVALID_ARGUMENT|thinking/i.test(tcMsg)) {
              const plainCfg: {
                systemInstruction: string;
                tools?: Array<{ googleSearch: Record<string, never> }>;
              } = { systemInstruction };
              if (useWebSearch) plainCfg.tools = [{ googleSearch: {} }];
              return await ai.models.generateContentStream({
                model: attempt.model,
                contents,
                config: plainCfg,
              });
            }
            throw tcErr;
          }
        };

        let stream: Awaited<ReturnType<typeof ai.models.generateContentStream>> | null = null;
        let lastGeminiErr: unknown = null;

        for (let i = 0; i < attempts.length; i++) {
          const attempt = attempts[i];
          try {
            stream = await openGeminiStream(attempt);
            if (i > 0) {
              writeEvent({
                type: 'meta',
                provider: 'gemini',
                providerName: 'Gemini',
                model: attempt.label,
                speed,
              });
            }
            break;
          } catch (err: unknown) {
            lastGeminiErr = err;
            const msg = err instanceof Error ? err.message : String(err || '');
            const isTransient = /503|UNAVAILABLE|high demand|overloaded|500|INTERNAL/i.test(msg);
            if (!isTransient || i === attempts.length - 1) {
              throw err;
            }
            await new Promise((r) => setTimeout(r, 450));
          }
        }

        if (!stream) {
          throw lastGeminiErr || new Error('Gemini stream could not be opened.');
        }

        const collectedSourcesMap = new Map<string, GroundingSource>();

        for await (const chunk of stream) {
          if (clientClosed) break;

          const parts = (
            chunk as {
              candidates?: Array<{
                content?: { parts?: Array<{ text?: string; thought?: boolean }> };
              }>;
            }
          )?.candidates?.[0]?.content?.parts;

          if (Array.isArray(parts) && parts.length > 0 && speed === 'thinking') {
            for (const part of parts) {
              if (!part?.text) continue;
              if (part.thought) {
                writeEvent({ type: 'thinking', text: part.text });
              } else {
                writeEvent({ type: 'delta', text: part.text });
              }
            }
          } else {
            const delta = chunk.text || '';
            if (delta) {
              writeEvent({ type: 'delta', text: delta });
            }
          }

          if (useWebSearch) {
            const grounding = extractGroundingMetadata(chunk);
            for (const src of grounding.sources) {
              if (!collectedSourcesMap.has(src.url)) {
                collectedSourcesMap.set(src.url, src);
              }
            }
          }
        }

        if (!clientClosed) {
          const sources = Array.from(collectedSourcesMap.values()).slice(0, 6);
          if (sources.length > 0) {
            writeEvent({ type: 'sources', sources });
          }
        }
      } else if (targetProvider === 'openai') {
        const directKey = getEnvSecret('OPENAI_API_KEY');
        const orKey = getEnvSecret('OPENROUTER_API_KEY');
        const isDirect = Boolean(directKey);
        const model =
          speed === 'fast'
            ? isDirect
              ? 'gpt-4o-mini'
              : 'openai/gpt-4o-mini'
            : speed === 'thinking'
            ? isDirect
              ? 'o3-mini'
              : 'openai/o3-mini'
            : isDirect
            ? 'gpt-4o'
            : 'openai/gpt-4o';

        await streamOpenAiCompatible({
          endpoint: isDirect
            ? 'https://api.openai.com/v1/chat/completions'
            : 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: isDirect ? directKey : orKey,
          model,
          systemInstruction,
          history: normalizedHistory,
          image: validImage,
          supportsVision: speed !== 'thinking',
          extraHeaders: isDirect ? undefined : { 'X-Title': 'CONNECT NEPAL 2.0' },
          signal: abortController.signal,
          writeEvent,
        });
      } else if (targetProvider === 'anthropic') {
        const directKey = getEnvSecret('ANTHROPIC_API_KEY');
        const orKey = getEnvSecret('OPENROUTER_API_KEY');
        if (directKey) {
          const model =
            speed === 'fast' ? 'claude-3-5-haiku-latest' : 'claude-3-7-sonnet-latest';
          await streamAnthropicDirect({
            apiKey: directKey,
            model,
            speed,
            systemInstruction,
            history: normalizedHistory,
            image: validImage,
            signal: abortController.signal,
            writeEvent,
          });
        } else {
          const model =
            speed === 'fast'
              ? 'anthropic/claude-3.5-haiku'
              : speed === 'thinking'
              ? 'anthropic/claude-3.7-sonnet:thinking'
              : 'anthropic/claude-3.7-sonnet';
          await streamOpenAiCompatible({
            endpoint: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: orKey,
            model,
            systemInstruction,
            history: normalizedHistory,
            image: validImage,
            supportsVision: true,
            extraHeaders: { 'X-Title': 'CONNECT NEPAL 2.0' },
            signal: abortController.signal,
            writeEvent,
          });
        }
      } else if (targetProvider === 'deepseek') {
        const directKey = getEnvSecret('DEEPSEEK_API_KEY');
        const orKey = getEnvSecret('OPENROUTER_API_KEY');
        const isDirect = Boolean(directKey);
        const model =
          speed === 'thinking'
            ? isDirect
              ? 'deepseek-reasoner'
              : 'deepseek/deepseek-r1'
            : isDirect
            ? 'deepseek-chat'
            : 'deepseek/deepseek-chat';

        await streamOpenAiCompatible({
          endpoint: isDirect
            ? 'https://api.deepseek.com/chat/completions'
            : 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: isDirect ? directKey : orKey,
          model,
          systemInstruction,
          history: normalizedHistory,
          image: null,
          supportsVision: false,
          extraHeaders: isDirect ? undefined : { 'X-Title': 'CONNECT NEPAL 2.0' },
          signal: abortController.signal,
          writeEvent,
        });
      } else {
        // Other AI: Groq (Llama 3.3 70B / DeepSeek R1 Distill) or OpenRouter (Llama / QwQ)
        const groqKey = getEnvSecret('GROQ_API_KEY');
        const orKey = getEnvSecret('OPENROUTER_API_KEY');
        const isGroq = Boolean(groqKey);
        const model =
          speed === 'thinking'
            ? isGroq
              ? 'deepseek-r1-distill-llama-70b'
              : 'qwen/qwq-32b'
            : isGroq
            ? 'llama-3.3-70b-versatile'
            : 'meta-llama/llama-3.3-70b-instruct';

        await streamOpenAiCompatible({
          endpoint: isGroq
            ? 'https://api.groq.com/openai/v1/chat/completions'
            : 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: isGroq ? groqKey : orKey,
          model,
          systemInstruction,
          history: normalizedHistory,
          image: null,
          supportsVision: false,
          extraHeaders: isGroq ? undefined : { 'X-Title': 'CONNECT NEPAL 2.0' },
          signal: abortController.signal,
          writeEvent,
        });
      }

      if (!clientClosed) {
        writeEvent({ type: 'done', latencyMs: Date.now() - startedAt });
      }
      if (!res.writableEnded) {
        res.end();
      }
    } catch (err: unknown) {
      if (clientClosed) {
        if (!res.writableEnded) res.end();
        return;
      }
      const rawMsg = err instanceof Error ? err.message : String(err || 'AI generation failed.');
      console.error(`AI Chat API (${targetProvider}) error:`, rawMsg);

      let parsedUpstreamMsg = '';
      try {
        let candidate = rawMsg;
        for (let depth = 0; depth < 3; depth++) {
          const jsonMatch = candidate.match(/\{[\s\S]*\}/);
          if (!jsonMatch) break;
          const parsed = JSON.parse(jsonMatch[0]) as { error?: { message?: string } };
          if (typeof parsed?.error?.message === 'string') {
            candidate = parsed.error.message;
            parsedUpstreamMsg = candidate.trim().slice(0, 180);
          } else {
            break;
          }
        }
      } catch {
        // ignore JSON parse failure
      }

      let friendly = 'Connect Nepal AI could not generate a response right now. Please try again in a moment.';
      if (/503|UNAVAILABLE|high demand|overloaded/i.test(rawMsg)) {
        friendly = 'Connect Nepal AI is experiencing high traffic right now. Please try again in a few seconds.';
      } else if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMsg)) {
        friendly = 'AI request limit reached temporarily. Please wait a few seconds and try again.';
      } else if (/403|401|API_KEY|permission|invalid.*key|authentication/i.test(rawMsg)) {
        friendly = 'AI service key is missing or invalid. Please check your configuration in Settings > Secrets.';
      } else if (/404|NOT_FOUND/i.test(rawMsg)) {
        friendly = 'AI service is temporarily unavailable. Please try again shortly.';
      } else if (parsedUpstreamMsg) {
        friendly = 'Connect Nepal AI could not complete that request. Please try again.';
      }

      writeEvent({ type: 'error', message: friendly });
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // =========================================================================
  // CONNECT NEPAL AI — IMAGE GENERATION & PROMPT ENHANCEMENT MODULE
  // =========================================================================
  const IMAGE_RATIO_DIMENSIONS: Record<string, { width: number; height: number }> = {
    '1:1': { width: 1024, height: 1024 },
    '16:9': { width: 1280, height: 720 },
    '9:16': { width: 720, height: 1280 },
    '4:3': { width: 1200, height: 900 },
    '3:4': { width: 900, height: 1200 },
  };

  const IMAGE_STYLE_DIRECTIVES: Record<string, string> = {
    illustration:
      'Rich modern editorial digital illustration with multi-layered atmospheric depth, harmonious linear and radial gradients, crisp silhouette shapes, expressive highlights, and subtle ambient lighting.',
    nepali_heritage:
      'Authentic Nepali cultural & Himalayan artistry — soaring snow peaks, prayer flags, pagoda silhouettes, carved woodwork motifs, warm saffron/crimson/cobalt Himalayan palette, golden hour sunbeams.',
    cinematic_poster:
      'Bold cinematic poster design with dramatic rim lighting, deep contrast, strong foreground/midground/background framing, lens glow effects, and striking focal composition.',
    minimal_logo:
      'Ultra-clean minimalist geometric brand mark and vector emblem centered on a refined backdrop, sharp symmetry, balanced negative space, crisp color harmony, scalable modern identity.',
    isometric_3d:
      'Detailed 3D isometric diorama illustration with consistent 30-degree isometric projection, soft directional light faces, crisp shadows, layered architectural/scenic details, and tactile highlights.',
    watercolor:
      'Soft atmospheric watercolor illustration using overlapping translucent organic washes, radial gradient blooms, soft Gaussian blur glows, delicate natural tones, and poetic negative space.',
    neon_cyberpunk:
      'Sleek dark midnight futuristic scene illuminated by glowing crimson, electric cyan, violet, and magenta neon lights, luminous reflections, atmospheric haze, and sharp architectural lines.',
    infographic:
      'Clean modern visual infographic / structured diagram with crisp vector icons, clear visual hierarchy, balanced spacing, polished accent cards, and legible visual storytelling.',
  };

  function sanitizeGeneratedSvg(rawOutput: string, width: number, height: number): string | null {
    const svgMatch = rawOutput.match(/<svg[\s\S]*?<\/svg>/i);
    if (!svgMatch) return null;
    let svg = svgMatch[0].trim();

    // Remove dangerous or external-resource tags
    svg = svg.replace(/<script[\s\S]*?<\/script>/gi, '');
    svg = svg.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
    svg = svg.replace(/<iframe[\s\S]*?<\/iframe>/gi, '');
    svg = svg.replace(/<object[\s\S]*?<\/object>/gi, '');
    svg = svg.replace(/<embed[^>]*>/gi, '');
    svg = svg.replace(/<link[^>]*>/gi, '');
    svg = svg.replace(/<meta[^>]*>/gi, '');

    // Remove inline event handlers (onclick, onload, onerror, etc.)
    svg = svg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

    // Strip javascript: URLs and external http(s) hrefs so SVG stays 100% self-contained & canvas-safe
    svg = svg.replace(/javascript\s*:/gi, '');
    svg = svg.replace(/(?:xlink:)?href\s*=\s*["']\s*https?:\/\/[^"']*["']/gi, '');
    svg = svg.replace(/url\(\s*['"]?\s*https?:\/\/[^)]*\)/gi, 'none');

    // Normalize root <svg> attributes
    const openTagMatch = svg.match(/^<svg\b[^>]*>/i);
    if (!openTagMatch) return null;
    let openTag = openTagMatch[0];
    if (!/xmlns\s*=/i.test(openTag)) {
      openTag = openTag.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    if (!/viewBox\s*=/i.test(openTag)) {
      openTag = openTag.replace(/^<svg/i, `<svg viewBox="0 0 ${width} ${height}"`);
    }
    if (!/\bwidth\s*=/i.test(openTag)) {
      openTag = openTag.replace(/^<svg/i, `<svg width="${width}"`);
    }
    if (!/\bheight\s*=/i.test(openTag)) {
      openTag = openTag.replace(/^<svg/i, `<svg height="${height}"`);
    }
    svg = openTag + svg.slice(openTagMatch[0].length);

    if (svg.length < 120 || svg.length > 90000) return null;
    return svg;
  }

  app.post('/api/ai/enhance-image-prompt', async (req: Request, res: Response) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const styleKey =
      typeof req.body?.style === 'string' && req.body.style in IMAGE_STYLE_DIRECTIVES
        ? req.body.style
        : 'illustration';

    if (!rawPrompt) {
      res.status(400).json({ error: 'Please enter a short idea to enhance.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Connect Nepal AI is temporarily unavailable. Please try again in a moment.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Enhance this image idea into one vivid, detailed, art-directed image prompt (max 55 words) tailored for the "${styleKey.replace('_', ' ')}" style. Preserve the user's language intent (if Nepali, produce a clear vivid English visual description with authentic Nepali cultural details). Return ONLY the enhanced prompt text with no quotes or preamble.\n\nIdea: ${rawPrompt.slice(0, 400)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });

      const enhanced = (response.text || '').trim().replace(/^["']|["']$/g, '');
      res.json({ enhancedPrompt: enhanced || rawPrompt });
    } catch (err) {
      console.error('AI prompt enhance error:', err);
      res.status(500).json({
        error: 'Could not enhance prompt right now. Please try again.',
      });
    }
  });

  app.post('/api/ai/generate-image', async (req: Request, res: Response) => {
    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 800) : '';
    const aspectRatio =
      typeof req.body?.aspectRatio === 'string' && req.body.aspectRatio in IMAGE_RATIO_DIMENSIONS
        ? req.body.aspectRatio
        : '1:1';
    const style =
      typeof req.body?.style === 'string' && req.body.style in IMAGE_STYLE_DIRECTIVES
        ? req.body.style
        : 'illustration';
    const variationNote =
      typeof req.body?.variationNote === 'string'
        ? req.body.variationNote.trim().slice(0, 200)
        : '';

    if (!rawPrompt) {
      res.status(400).json({ error: 'Please describe the image you want to generate.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Connect Nepal AI Image Studio is temporarily unavailable. Please try again shortly.',
      });
      return;
    }

    const { width, height } = IMAGE_RATIO_DIMENSIONS[aspectRatio];
    const styleDirective = IMAGE_STYLE_DIRECTIVES[style];
    const startedAt = Date.now();

    const systemInstruction = [
      `You are Connect Nepal AI Image Studio (founded by Dipak Chaudhary), an elite digital illustrator and vector art director.`,
      `Your job is to create breathtaking, richly layered, publication-grade SVG artwork matching the user's prompt.`,
      `Output format (STRICT):`,
      `TITLE: <short 3-6 word artwork title>`,
      `CAPTION: <1 crisp sentence describing the generated artwork>`,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
      `  ...rich multi-layered SVG artwork...`,
      `</svg>`,
      `Artistic quality rules:`,
      `- Fill the entire ${width}x${height} canvas edge-to-edge with a rich backdrop gradient and atmospheric depth layers (background sky/environment, midground landmarks/elements, detailed foreground focal subject, light rays/glows/particles).`,
      `- Use <defs> with multiple <linearGradient>, <radialGradient>, subtle <filter id="glow"><feGaussianBlur .../></filter>, and <clipPath> to create vivid depth, shading, reflections, and lighting.`,
      `- Craft expressive, organic, well-proportioned <path>, <polygon>, <circle>, <ellipse>, and grouped <g> elements — NEVER draw crude stick figures, empty boxes, or placeholder wireframes.`,
      `- Use at least 25-60 thoughtfully composed SVG elements with a cohesive, museum-quality color palette.`,
      `- Only include <text> inside the SVG if the user asks for a poster, greeting card, logo with text, or infographic; otherwise keep the illustration pure visual art.`,
      `- Do NOT use <script>, <foreignObject>, external image URLs, or inline event handlers. Keep everything 100% self-contained pure SVG.`,
      `- Keep the total SVG under 28,000 characters so it stays fast and crisp.`,
    ].join('\n');

    const userPromptText = [
      `Create custom artwork for this prompt: "${rawPrompt}"`,
      `Style direction: ${styleDirective}`,
      `Canvas size: ${width}x${height} (aspect ratio ${aspectRatio}).`,
      variationNote ? `Variation focus: ${variationNote}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const modelAttempts: Array<{ model: string; thinkingLevel?: ThinkingLevel; delayMs?: number }> = [
      { model: 'gemini-3.1-flash-lite' },
      { model: 'gemini-3.1-flash-lite', delayMs: 650 },
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 450 },
    ];

    let rawText = '';
    let lastErr: unknown = null;

    for (let i = 0; i < modelAttempts.length; i++) {
      const attempt = modelAttempts[i];
      if (attempt.delayMs && i > 0) {
        await new Promise((r) => setTimeout(r, attempt.delayMs));
      }
      try {
        const response = await ai.models.generateContent({
          model: attempt.model,
          contents: userPromptText,
          config: {
            systemInstruction,
            ...(attempt.thinkingLevel
              ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
              : {}),
          },
        });
        rawText = (response.text || '').trim();
        if (rawText && /<svg[\s\S]*?<\/svg>/i.test(rawText)) {
          break;
        }
        lastErr = new Error('Artwork output was incomplete.');
      } catch (err: unknown) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err || '');
        const isTransient = /503|UNAVAILABLE|high demand|overloaded|429|timeout|fetch/i.test(msg);
        if (isTransient && i < modelAttempts.length - 1) {
          continue;
        }
        if (!isTransient) break;
      }
    }

    if (!rawText) {
      const rawMsg = lastErr instanceof Error ? lastErr.message : String(lastErr || '');
      console.error('AI Image Studio generation error:', rawMsg);
      let friendly = 'Connect Nepal AI could not generate that image right now. Please try again.';
      if (/503|UNAVAILABLE|high demand|overloaded/i.test(rawMsg)) {
        friendly = 'Connect Nepal AI Image Studio is busy right now. Please try again in a few seconds.';
      } else if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMsg)) {
        friendly = 'Image generation rate limit reached temporarily. Please wait a moment and try again.';
      }
      res.status(503).json({ error: friendly });
      return;
    }

    const cleanSvg = sanitizeGeneratedSvg(rawText, width, height);
    if (!cleanSvg) {
      res.status(502).json({
        error: 'Could not render the generated artwork cleanly. Please try refining your prompt.',
      });
      return;
    }

    const titleMatch = rawText.match(/^TITLE:\s*(.+)$/im);
    const captionMatch = rawText.match(/^CAPTION:\s*(.+)$/im);
    const title = (titleMatch?.[1] || rawPrompt.slice(0, 48))
      .replace(/[*#`]/g, '')
      .trim()
      .slice(0, 80);
    const caption = (captionMatch?.[1] || `Custom ${style.replace('_', ' ')} artwork generated by Connect Nepal AI.`)
      .replace(/[*#`]/g, '')
      .trim()
      .slice(0, 220);

    const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from(cleanSvg, 'utf-8').toString('base64')}`;

    res.json({
      title,
      caption,
      svgDataUrl,
      width,
      height,
      aspectRatio,
      style,
      latencyMs: Date.now() - startedAt,
    });
  });

  // =========================================================================
  // MEDIA UPLOAD & HTTP 206 RANGE VIDEO STREAMING (/api/media/*)
  // =========================================================================
  const MEDIA_UPLOAD_DIR = path.join(__dirname, 'uploads', 'media');
  fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });

  const MAX_MEDIA_UPLOAD_BYTES = 60 * 1024 * 1024; // 60 MB hard limit

  const MIME_BY_EXT: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.ogv': 'video/ogg',
    '.ogg': 'video/ogg',
    '.3gp': 'video/3gpp',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };

  const EXT_BY_MIME: Record<string, string> = {
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
    'video/ogg': '.ogv',
    'video/3gpp': '.3gp',
    'video/x-matroska': '.mkv',
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/webm': '.webm',
    'audio/ogg': '.ogg',
    'audio/wav': '.wav',
    'audio/mp4': '.m4a',
    'audio/aac': '.aac',
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
  };

  app.post('/api/media/upload', (req: Request, res: Response) => {
    const rawContentType = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const rawNameHeader = String(req.headers['x-media-filename'] || '');
    let decodedName = rawNameHeader;
    try {
      decodedName = decodeURIComponent(rawNameHeader);
    } catch {
      // keep raw header if not URI-encoded
    }

    const nameExt = path.extname(decodedName).toLowerCase();
    const ext =
      nameExt && nameExt in MIME_BY_EXT
        ? nameExt
        : rawContentType in EXT_BY_MIME
        ? EXT_BY_MIME[rawContentType]
        : rawContentType.startsWith('video/')
        ? '.mp4'
        : rawContentType.startsWith('audio/')
        ? '.webm'
        : rawContentType.startsWith('image/')
        ? '.jpg'
        : '';

    if (!ext || !(ext in MIME_BY_EXT)) {
      res.status(400).json({
        error: 'Unsupported media format. Please upload MP4, WebM, MOV, JPG, PNG, WebP, or audio files.',
      });
      return;
    }

    const resolvedMime =
      rawContentType && rawContentType !== 'application/octet-stream' && rawContentType in EXT_BY_MIME
        ? rawContentType
        : MIME_BY_EXT[ext];
    const kind = resolvedMime.startsWith('video/')
      ? 'video'
      : resolvedMime.startsWith('audio/')
      ? 'audio'
      : 'image';
    const prefix = kind === 'video' ? 'vid' : kind === 'audio' ? 'aud' : 'img';
    const safeFilename = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    const targetPath = path.join(MEDIA_UPLOAD_DIR, safeFilename);

    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > MAX_MEDIA_UPLOAD_BYTES) {
      res.status(413).json({ error: 'Media file exceeds the 60 MB upload limit.' });
      return;
    }

    const writeStream = fs.createWriteStream(targetPath);
    let receivedBytes = 0;
    let finished = false;

    const failAndCleanup = (statusCode: number, message: string) => {
      if (finished) return;
      finished = true;
      writeStream.destroy();
      fs.unlink(targetPath, () => {});
      if (!res.headersSent) {
        res.status(statusCode).json({ error: message });
      }
    };

    req.on('data', (chunk: Buffer) => {
      if (finished) return;
      receivedBytes += chunk.length;
      if (receivedBytes > MAX_MEDIA_UPLOAD_BYTES) {
        failAndCleanup(413, 'Media file exceeds the 60 MB upload limit.');
        req.resume();
      }
    });

    req.on('error', () => {
      failAndCleanup(500, 'Upload connection interrupted. Please try again.');
    });

    req.on('aborted', () => {
      failAndCleanup(499, 'Upload was cancelled.');
    });

    writeStream.on('error', () => {
      failAndCleanup(500, 'Could not save media file on the server.');
    });

    writeStream.on('finish', () => {
      if (finished) return;
      finished = true;
      if (receivedBytes === 0) {
        fs.unlink(targetPath, () => {});
        res.status(400).json({ error: 'Uploaded file is empty.' });
        return;
      }
      res.status(201).json({
        url: `/api/media/${safeFilename}`,
        filename: safeFilename,
        mimeType: resolvedMime,
        size: receivedBytes,
        kind,
      });
    });

    req.pipe(writeStream);
  });

  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]{2,5}$/.test(filename)) {
      res.status(400).json({ error: 'Invalid media filename.' });
      return;
    }

    const filePath = path.join(MEDIA_UPLOAD_DIR, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const pipeMediaStream = (stream: fs.ReadStream) => {
      res.on('close', () => {
        if (!stream.destroyed) stream.destroy();
      });
      stream.on('error', () => {
        if (!stream.destroyed) stream.destroy();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Could not read media file.' });
        } else if (!res.writableEnded) {
          res.end();
        }
      });
      stream.pipe(res);
    };

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkSize));
      pipeMediaStream(fs.createReadStream(filePath, { start, end }));
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(totalSize));
    pipeMediaStream(fs.createReadStream(filePath));
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ...(disableHmr ? { ws: false, watch: null } : {}),
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', async (_req: Request, res: Response, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) {
            next();
            return;
          }
          const startMarker = 'const transport = normalizeModuleRunnerTransport((() => {';
          const endMarker = '\nlet willUnload = false;';
          const startIdx = transformed.code.indexOf(startMarker);
          const endIdx = startIdx !== -1 ? transformed.code.indexOf(endMarker, startIdx) : -1;
          const patchedCode =
            startIdx !== -1 && endIdx > startIdx
              ? transformed.code.slice(0, startIdx) +
                'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });' +
                transformed.code.slice(endIdx)
              : transformed.code;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.status(200).send(patchedCode);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CONNECT NEPAL 2.0 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CONNECT NEPAL server:', err);
  process.exit(1);
});
