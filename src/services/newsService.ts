import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import { NepalNewsResponse, NewsPost } from '../types';

export const NEPAL_NEWS_TOPICS = [
  'Top Stories',
  'Politics & Policy',
  'Economy & NEPSE',
  'Tech & Startups',
  'Sports & Cricket',
  'Tourism & Heritage',
  'Weather & Highways',
  'Culture & Lifestyle',
] as const;

export const DEFAULT_NEWS_TOPICS: string[] = [
  'Top Stories',
  'Economy & NEPSE',
  'Tech & Startups',
  'Sports & Cricket',
];

export const NEPAL_CITIES = [
  'All Nepal',
  'Kathmandu',
  'Pokhara',
  'Lalitpur',
  'Bhaktapur',
  'Biratnagar',
  'Chitwan',
  'Butwal',
  'Birgunj',
  'Dharan',
  'Nepalgunj',
  'Dhangadhi',
] as const;

import { apiUrl, isJsonResponse } from '../utils/api';
import { NewsArticle } from '../types';

export interface FetchNepalNewsParams {
  topics?: string[];
  city?: string;
  query?: string;
  language?: 'en' | 'np';
  forceRefresh?: boolean;
  signal?: AbortSignal;
}

const CURATED_NEPAL_PORTAL_FALLBACK: NewsArticle[] = [
  {
    id: 'np-portal-onlinekhabar',
    headline: 'ताजा राष्ट्रिय तथा प्रदेश समाचार — OnlineKhabar',
    summary:
      'राजनीति, अर्थतन्त्र, शेयर बजार (NEPSE), प्रविधि, खेलकुद र प्रदेशभरका ताजा समाचार प्रत्यक्ष हेर्नुहोस्।',
    category: 'Top Stories',
    location: 'Kathmandu',
    publishedTime: 'Live Portal',
    sourceName: 'OnlineKhabar',
    sourceUrl: 'https://www.onlinekhabar.com/',
  },
  {
    id: 'np-portal-setopati',
    headline: 'नेपालको डिजिटल पत्रिका — Setopati ताजा अपडेट',
    summary:
      'राष्ट्रिय राजनीति, सामाजिक विश्लेषण, विकास निर्माण तथा अन्तर्राष्ट्रिय समाचारका विश्वसनीय रिपोर्टहरू।',
    category: 'Politics & Policy',
    location: 'Lalitpur',
    publishedTime: 'Live Portal',
    sourceName: 'Setopati',
    sourceUrl: 'https://www.setopati.com/',
  },
  {
    id: 'np-portal-kantipur',
    headline: 'ईकान्तिपुर — दैनिक मुख्य समाचार र अर्थ–वाणिज्य',
    summary:
      'अर्थतन्त्र, राष्ट्र बैंक नीति, कृषि, पर्यटन, शिक्षा र प्रदेशका मुख्य खबरहरू पढ्नुहोस्।',
    category: 'Economy & NEPSE',
    location: 'Kathmandu',
    publishedTime: 'Live Portal',
    sourceName: 'eKantipur',
    sourceUrl: 'https://ekantipur.com/',
  },
  {
    id: 'np-portal-bbc-nepali',
    headline: 'बीबीसी नेपाली सेवा — नेपाल र विश्व समाचार',
    summary: 'नेपाल, दक्षिण एसिया र विश्वभरका निष्पक्ष समाचार, रिपोर्ट र अन्तर्वार्ता।',
    category: 'Top Stories',
    location: 'Nepal',
    publishedTime: 'Live Portal',
    sourceName: 'BBC Nepali',
    sourceUrl: 'https://www.bbc.com/nepali',
  },
  {
    id: 'np-portal-techpana',
    headline: 'टेकपाना — नेपालको प्रविधि, स्टार्टअप र एआई समाचार',
    summary:
      'डिजिटल नेपाल, साइबर सुरक्षा, टेलिकम, मोबाइल एप तथा नेपाली स्टार्टअप इकोसिस्टमका खबर।',
    category: 'Tech & Startups',
    location: 'Kathmandu',
    publishedTime: 'Live Portal',
    sourceName: 'TechPana',
    sourceUrl: 'https://techpana.com/',
  },
  {
    id: 'np-portal-himalayantimes',
    headline: 'The Himalayan Times — Breaking News & Nepal Updates',
    summary:
      'Daily English journalism covering Nepal governance, aviation, trekking, business, and cricket.',
    category: 'Tourism & Heritage',
    location: 'Kathmandu',
    publishedTime: 'Live Portal',
    sourceName: 'The Himalayan Times',
    sourceUrl: 'https://thehimalayantimes.com/',
  },
];

function stripHtmlClient(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function formatRelTimeClient(dateStr?: string): string {
  const ts = dateStr ? Date.parse(dateStr) : NaN;
  if (!Number.isFinite(ts)) return 'Recent';
  const mins = Math.max(1, Math.floor((Date.now() - ts) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

async function fetchRssViaBridge(
  rssUrl: string,
  sourceName: string,
  category: string,
  fallbackCity: string,
  signal?: AbortSignal
): Promise<NewsArticle[]> {
  try {
    const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`;
    const resp = await fetch(endpoint, { signal: signal || AbortSignal.timeout(6500) });
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      status?: string;
      items?: Array<{
        title?: string;
        link?: string;
        pubDate?: string;
        description?: string;
        author?: string;
      }>;
    };
    if (json.status !== 'ok' || !Array.isArray(json.items)) return [];

    return json.items
      .slice(0, 8)
      .map((item, idx): NewsArticle | null => {
        let headline = stripHtmlClient(item.title || '').slice(0, 200);
        if (!headline || headline.length < 6) return null;

        let resolvedSource = sourceName;
        const dashSplit = headline.lastIndexOf(' - ');
        if (sourceName === 'Google News Nepal' && dashSplit > 15) {
          resolvedSource = headline.slice(dashSplit + 3).trim().slice(0, 80) || resolvedSource;
          headline = headline.slice(0, dashSplit).trim();
        }

        const desc = stripHtmlClient(item.description || '');
        const summary =
          desc && desc.length >= 20 && desc !== headline
            ? desc.slice(0, 400)
            : `${resolvedSource} बाट प्रकाशित ताजा समाचार। पूरा विवरण पढ्न तलको लिङ्क खोल्नुहोस्।`;

        return {
          id: `br-rss-${idx}-${Date.now()}`,
          headline,
          summary,
          category,
          location: fallbackCity !== 'All Nepal' ? fallbackCity : 'Nepal',
          publishedTime: formatRelTimeClient(item.pubDate),
          sourceName: resolvedSource,
          sourceUrl:
            item.link && /^https?:\/\//i.test(item.link) ? item.link : undefined,
        };
      })
      .filter((a): a is NewsArticle => Boolean(a));
  } catch {
    return [];
  }
}

async function fetchBrowserNepalNewsFallback(
  params: FetchNepalNewsParams
): Promise<NepalNewsResponse> {
  const language = params.language === 'np' ? 'np' : 'en';
  const city = params.city?.trim() || 'All Nepal';
  const queryText = params.query?.trim() || '';
  const effectiveTopics =
    params.topics && params.topics.length > 0
      ? params.topics
      : ['Top Stories', 'Economy & NEPSE', 'Tech & Startups', 'Sports & Cricket'];

  const searchPart = queryText
    ? queryText
    : city !== 'All Nepal'
    ? `${city} Nepal`
    : language === 'np'
    ? 'नेपाल समाचार'
    : 'Nepal latest news';

  const gnewsUrl =
    language === 'np'
      ? `https://news.google.com/rss/search?q=${encodeURIComponent(searchPart)}&hl=ne&gl=NP&ceid=NP:ne`
      : `https://news.google.com/rss/search?q=${encodeURIComponent(searchPart)}&hl=en-US&gl=NP&ceid=NP:en`;

  const feedConfigs =
    language === 'np'
      ? [
          { url: 'https://www.onlinekhabar.com/feed', name: 'OnlineKhabar', cat: 'Top Stories' },
          { url: 'https://feeds.bbci.co.uk/nepali/rss.xml', name: 'BBC Nepali', cat: 'Top Stories' },
          { url: 'https://techpana.com/feed', name: 'TechPana', cat: 'Tech & Startups' },
          { url: gnewsUrl, name: 'Google News Nepal', cat: 'Top Stories' },
        ]
      : [
          { url: 'https://english.onlinekhabar.com/feed', name: 'OnlineKhabar English', cat: 'Top Stories' },
          { url: 'https://thehimalayantimes.com/feed', name: 'The Himalayan Times', cat: 'Top Stories' },
          { url: gnewsUrl, name: 'Google News Nepal', cat: 'Top Stories' },
        ];

  const settled = await Promise.all(
    feedConfigs.map((f) => fetchRssViaBridge(f.url, f.name, f.cat, city, params.signal))
  );
  const merged = settled.flat();
  const seen = new Set<string>();
  const deduped: NewsArticle[] = [];

  for (const item of merged) {
    const key = item.headline.toLowerCase().slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  const articles = deduped.length > 0 ? deduped.slice(0, 12) : CURATED_NEPAL_PORTAL_FALLBACK;
  const sources = articles
    .filter((a) => Boolean(a.sourceUrl))
    .slice(0, 8)
    .map((a) => {
      let domain = '';
      try {
        domain = a.sourceUrl ? new URL(a.sourceUrl).hostname.replace(/^www\./, '') : '';
      } catch {
        domain = '';
      }
      return {
        title: `${a.sourceName} — ${a.headline.slice(0, 60)}`,
        url: a.sourceUrl || '',
        domain,
      };
    });

  return {
    articles,
    sources,
    searchQueries: [searchPart],
    fetchedAt: new Date().toISOString(),
    city,
    topics: effectiveTopics,
    query: queryText,
    cached: false,
  };
}

export async function fetchNepalNews(
  params: FetchNepalNewsParams
): Promise<NepalNewsResponse> {
  try {
    const response = await fetch(apiUrl('/api/news/nepal'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: params.signal,
      body: JSON.stringify({
        topics: params.topics,
        city: params.city,
        query: params.query,
        language: params.language || 'en',
        forceRefresh: Boolean(params.forceRefresh),
      }),
    });

    if (response.ok && isJsonResponse(response)) {
      const data = (await response.json()) as NepalNewsResponse;
      if (Array.isArray(data?.articles)) {
        return data;
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // Fall back to direct browser RSS bridge on static deployments
  }

  return fetchBrowserNepalNewsFallback(params);
}

export async function saveUserNewsPreferences(
  userId: string,
  prefs: { newsTopics: string[]; newsCity: string }
): Promise<void> {
  const cleanTopics = Array.from(
    new Set(prefs.newsTopics.map((t) => t.trim()).filter(Boolean))
  ).slice(0, 12);

  const cleanCity = (prefs.newsCity || 'All Nepal').trim().slice(0, 60);

  try {
    await updateDoc(doc(db, 'users', userId), {
      newsTopics: cleanTopics.length > 0 ? cleanTopics : DEFAULT_NEWS_TOPICS,
      newsCity: cleanCity || 'All Nepal',
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    throw err;
  }
}

export function subscribeToNewsPosts(
  onUpdate: (posts: NewsPost[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'news_posts'),
    where('isPublished', '==', true)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const posts = snapshot.docs
        .map((d) => d.data() as NewsPost)
        .sort((a, b) => {
          const timeA = Date.parse(a.createdAt || '') || 0;
          const timeB = Date.parse(b.createdAt || '') || 0;
          return timeB - timeA;
        });
      onUpdate(posts);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'news_posts');
      } catch (handledErr) {
        onError?.(handledErr);
      }
    }
  );
}

export interface CreateNewsPostInput {
  headline: string;
  content: string;
  category: string;
  location: string;
  language: 'np' | 'en';
  sourceName: string;
  sourceUrl?: string;
  imageUrl?: string;
  isBreaking: boolean;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
}

export async function createNewsPost(input: CreateNewsPostInput): Promise<NewsPost> {
  const id = `news_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();

  const headline = input.headline.trim().slice(0, 200);
  const content = input.content.trim().slice(0, 4000);
  const category = (input.category.trim() || 'Top Stories').slice(0, 60);
  const location = (input.location.trim() || 'Nepal').slice(0, 80);
  const language: 'np' | 'en' = input.language === 'en' ? 'en' : 'np';
  const sourceName = (input.sourceName.trim() || input.authorName.trim() || 'Connect Nepal Reporter').slice(0, 100);
  const authorName = (input.authorName.trim() || 'Connect Nepal User').slice(0, 100);

  if (!headline) {
    throw new Error('Please enter a news headline.');
  }
  if (!content) {
    throw new Error('Please write the news story.');
  }

  const payload: NewsPost = {
    id,
    headline,
    content,
    category,
    location,
    language,
    sourceName,
    isBreaking: Boolean(input.isBreaking),
    authorId: input.authorId,
    authorName,
    likesCount: 0,
    likedBy: [],
    isPublished: true,
    createdAt: now,
    updatedAt: now,
  };

  const trimmedSourceUrl = input.sourceUrl?.trim();
  if (trimmedSourceUrl && /^https?:\/\//i.test(trimmedSourceUrl)) {
    payload.sourceUrl = trimmedSourceUrl.slice(0, 1000);
  }

  const trimmedImageUrl = input.imageUrl?.trim();
  if (trimmedImageUrl && trimmedImageUrl.length <= 350000) {
    payload.imageUrl = trimmedImageUrl;
  }

  const trimmedAvatar = input.authorPhotoURL?.trim();
  if (trimmedAvatar && trimmedAvatar.length <= 5000) {
    payload.authorPhotoURL = trimmedAvatar;
  }

  try {
    await setDoc(doc(db, 'news_posts', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `news_posts/${id}`);
    throw err;
  }
}

export async function toggleNewsPostLike(
  post: NewsPost,
  userId: string
): Promise<void> {
  const currentLikedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
  const alreadyLiked = currentLikedBy.includes(userId);
  const nextLikedBy = alreadyLiked
    ? currentLikedBy.filter((uid) => uid !== userId)
    : Array.from(new Set([...currentLikedBy, userId])).slice(0, 500);

  try {
    await updateDoc(doc(db, 'news_posts', post.id), {
      likedBy: nextLikedBy,
      likesCount: nextLikedBy.length,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `news_posts/${post.id}`);
    throw err;
  }
}

export async function deleteNewsPost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'news_posts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `news_posts/${postId}`);
    throw err;
  }
}

