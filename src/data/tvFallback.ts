import { TvCategory, TvChannel } from '../types';

export const VERIFIED_TV_CHANNELS: TvChannel[] = [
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
    streamUrl:
      'https://janya-digimix.akamaized.net/vglive-sk-109639/nepali/ngrp:angelnepali_all/playlist.m3u8',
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
    streamUrl:
      'https://vs-hls-push-ww-live.akamaized.net/x=4/i=urn:bbc:pips:service:bbc_news_channel_hd/iptv_hd_abr_v1.m3u8',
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
    streamUrl:
      'https://d2e1asnsl7br7b.cloudfront.net/7782e205e72f43aeb4a48ec97f66ebbe/index.m3u8',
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
    streamUrl:
      'https://live.france24.com/hls/live/2037218-b/F24_EN_HI_HLS/master_5000.m3u8',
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

function mapIptvGroupToCategory(rawGroup: string): TvCategory {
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

function sanitizeHttpUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return undefined;
}

export function parseIptvM3uClient(m3uText: string): TvChannel[] {
  const lines = m3uText.split(/\r?\n/);
  const parsed: TvChannel[] = [];
  let currentMeta: {
    name: string;
    logoUrl?: string;
    category: TvCategory;
    quality: string;
  } | null = null;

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
      const cleanUrl = sanitizeHttpUrl(line);
      if (cleanUrl) {
        const isNepal =
          /nepal|kantipur|divya|mithila|janakpur|indigenous|capitaltv|raynews|public/i.test(
            `${currentMeta.name} ${cleanUrl}`
          );
        const slug = currentMeta.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40);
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
          logoUrl: sanitizeHttpUrl(currentMeta.logoUrl),
        });
      }
      currentMeta = null;
    }
  }
  return parsed;
}
