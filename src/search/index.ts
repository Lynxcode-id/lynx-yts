import { httpGet, type HttpResponse } from '../http/client.js';
import { CHROME_DESKTOP, USER_AGENT_ROTATION } from '../http/user-agents.js';
import {
  parsePlaylistInitialData,
  parseSearchResultInitialData,
  parseVideoInitialData
} from './parsers.js';
import { parsePlaylistLastUpdateTime, parseNumbers } from './util.js';
import {
  YtsError,
  type ChannelResult,
  type LiveResult,
  type PlaylistMetadata,
  type PlaylistResult,
  type SearchItem,
  type SearchOptions,
  type SearchResult,
  type VideoMetadata,
  type VideoResult
} from './types.js';

export * from './types.js';

const MAX_RETRY_ATTEMPTS = 3;
const RETRY_INTERVAL = 333; // ms

/**
 * Consent cookie so YouTube serves the page instead of a consent redirect
 * (EU / some datacenter IPs). Override with `options.cookies`.
 */
const DEFAULT_COOKIES: Record<string, string> = { SOCS: 'CAI' };

const BASE_URL = 'https://www.youtube.com';
const origin = (o: SearchOptions) => (o.baseUrl ?? BASE_URL).replace(/\/+$/, '');

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* de-duplicating filters (same behaviour as yt-search)                */
/* ------------------------------------------------------------------ */

const firstBy = <T>(key: (x: T) => unknown) => (x: T, i: number, all: T[]) =>
  all.findIndex((y) => key(y) === key(x)) === i;

export const videoFilter = (x: SearchItem, i: number, all: SearchItem[]): x is VideoResult =>
  x.type === 'video' && firstBy<SearchItem>((v) => (v as VideoResult).videoId)(x, i, all);

export const playlistFilter = (x: SearchItem, i: number, all: SearchItem[]): x is PlaylistResult =>
  x.type === 'list' && firstBy<SearchItem>((v) => (v as PlaylistResult).listId)(x, i, all);

export const channelFilter = (x: SearchItem, i: number, all: SearchItem[]): x is ChannelResult =>
  x.type === 'channel' && firstBy<SearchItem>((v) => (v as ChannelResult).url)(x, i, all);

export const liveFilter = (x: SearchItem, i: number, all: SearchItem[]): x is LiveResult =>
  x.type === 'live' && firstBy<SearchItem>((v) => (v as LiveResult).videoId)(x, i, all);

export const allFilter = (x: SearchItem, i: number, all: SearchItem[]): boolean =>
  ['video', 'list', 'channel', 'live'].includes(x.type) &&
  firstBy<SearchItem>((v) => v.url)(x, i, all);

/* ------------------------------------------------------------------ */
/* transport + retry                                                   */
/* ------------------------------------------------------------------ */

const NON_RETRIABLE = new Set(['VIDEO_UNAVAILABLE', 'PLAYLIST_ERROR', 'NO_QUERY', 'BAD_OPTIONS']);

function isRetriable(err: unknown): boolean {
  if (err instanceof YtsError) {
    if (NON_RETRIABLE.has(err.code)) return false;
    if (err.code === 'HTTP_ERROR' && err.status && err.status >= 400 && err.status < 500 && err.status !== 429) {
      return false;
    }
  }
  return true;
}

async function fetchHtml(url: string, o: SearchOptions, attempt: number, lang: string): Promise<HttpResponse> {
  const userAgent = o.userAgent ?? USER_AGENT_ROTATION[attempt % USER_AGENT_ROTATION.length] ?? CHROME_DESKTOP;

  const res = await httpGet(url, {
    timeout: o.timeout,
    maxHeaderSize: o.maxHeaderSize,
    cookies: { ...DEFAULT_COOKIES, ...o.cookies },
    headers: {
      'user-agent': userAgent,
      accept: 'text/html,application/xhtml+xml',
      'accept-encoding': 'gzip, deflate, br',
      'accept-language': lang
    }
  });

  if (res.status !== 200) {
    throw new YtsError('HTTP_ERROR', `http status: ${res.status}`, { status: res.status });
  }
  return res;
}

async function withRetry<T>(o: SearchOptions, run: (attempt: number) => Promise<T>): Promise<T> {
  const retries = o.MAX_RETRY_ATTEMPTS ?? MAX_RETRY_ATTEMPTS;
  const base = o.RETRY_INTERVAL ?? RETRY_INTERVAL;

  for (let attempt = 0; ; attempt++) {
    try {
      return await run(attempt);
    } catch (err) {
      if (attempt >= retries || !isRetriable(err)) throw err;
      await sleep(Math.pow(2, attempt) * base);
    }
  }
}

/* ------------------------------------------------------------------ */
/* public operations                                                   */
/* ------------------------------------------------------------------ */

async function searchOnce(o: SearchOptions, attempt: number): Promise<SearchResult> {
  const text = o.query ?? o.search;
  if (!text) throw new YtsError('NO_QUERY', 'yts: no query given');

  const params = new URLSearchParams({ search_query: text, hl: o.hl ?? 'en', gl: o.gl ?? 'US' });
  if (o.category) params.set('category', o.category);
  if (o.sp) params.set('sp', o.sp);

  const { body } = await fetchHtml(`${origin(o)}/results?${params}`, o, attempt, 'en-US');

  const page = parseSearchResultInitialData(body);

  // A page where every recognised item failed to parse is a broken page: retry.
  if (page.items.length === 0 && page.errors.length > 0) {
    throw new YtsError('PARSE_ERROR', page.errors[page.errors.length - 1]!.message, {
      cause: page.errors[page.errors.length - 1]
    });
  }

  const items = page.items;
  const playlists = items.filter(playlistFilter);
  const channels = items.filter(channelFilter);

  return {
    all: items.filter(allFilter),
    videos: items.filter(videoFilter),
    live: items.filter(liveFilter),
    playlists,
    lists: playlists,
    channels,
    accounts: channels
  };
}

async function videoOnce(o: SearchOptions, attempt: number): Promise<VideoMetadata> {
  const hl = o.hl ?? 'en';
  const gl = o.gl ?? 'US';
  const url = `${origin(o)}/watch?hl=${hl}&gl=${gl}&v=${encodeURIComponent(o.videoId!)}`;

  const { body } = await fetchHtml(url, o, attempt, `${hl}-${gl}`);
  const video = parseVideoInitialData(body);

  // Some pages no longer carry duration / views: fill them in from search results.
  if (!video.description || !video.timestamp || !video.seconds || !video.views) {
    let q = video.title;
    while (q && q.startsWith('-')) q = q.slice(1); // a leading "-" breaks searching
    if (!q) return video;

    await sleep(1500); // be gentle, avoid throttling
    try {
      const found = await searchOnce({ ...o, query: q, videoId: undefined }, attempt);
      const match = found.videos.find((v) => v.videoId === video.videoId);
      if (match) {
        for (const key of Object.keys(video) as Array<keyof VideoMetadata>) {
          const v = (match as unknown as Record<string, unknown>)[key];
          if (v) (video as unknown as Record<string, unknown>)[key] = v;
        }
      }
    } catch {
      /* best effort: keep the metadata we already have */
    }
  }

  return video;
}

async function playlistOnce(o: SearchOptions, attempt: number): Promise<PlaylistMetadata> {
  const hl = o.hl ?? 'en';
  const gl = o.gl ?? 'US';
  const id = o.listId ?? o.playlistId!;
  const url = `${origin(o)}/playlist?hl=${hl}&gl=${gl}&list=${encodeURIComponent(id)}`;

  const { body } = await fetchHtml(url, o, attempt, `${hl}-${gl}`);
  return parsePlaylistInitialData(body);
}

type Callback<T> = (err: Error | undefined, data?: T) => void;

/** Search YouTube. */
export function search(query: string | (SearchOptions & { videoId?: undefined; listId?: undefined; playlistId?: undefined })): Promise<SearchResult>;
/** Metadata of a single video. */
export function search(options: SearchOptions & { videoId: string }): Promise<VideoMetadata>;
/** Metadata of a single playlist. */
export function search(options: SearchOptions & ({ listId: string } | { playlistId: string })): Promise<PlaylistMetadata>;
export function search(query: string | SearchOptions): Promise<SearchResult | VideoMetadata | PlaylistMetadata>;
export function search(query: string | SearchOptions, callback: Callback<SearchResult | VideoMetadata | PlaylistMetadata>): void;
export function search(
  query: string | SearchOptions,
  callback?: Callback<SearchResult | VideoMetadata | PlaylistMetadata>
): Promise<SearchResult | VideoMetadata | PlaylistMetadata> | void {
  const promise = run(query);

  if (!callback) return promise;
  promise.then(
    (data) => callback(undefined, data),
    (err: Error) => callback(err)
  );
}

function run(query: string | SearchOptions): Promise<SearchResult | VideoMetadata | PlaylistMetadata> {
  const o: SearchOptions = typeof query === 'string' ? { query } : { ...query };

  if (o.videoId) return withRetry(o, (attempt) => videoOnce(o, attempt));
  if (o.listId || o.playlistId) return withRetry(o, (attempt) => playlistOnce(o, attempt));

  return withRetry(o, (attempt) => searchOnce(o, attempt));
}

/** Metadata of a single video by id. */
export function video(videoId: string, options: SearchOptions = {}): Promise<VideoMetadata> {
  return search({ ...options, videoId });
}

/** Metadata of a single playlist by id. */
export function playlist(listId: string, options: SearchOptions = {}): Promise<PlaylistMetadata> {
  return search({ ...options, listId });
}

/** Parsing helpers, exposed for tests and advanced use. */
export const parse = {
  searchResults: parseSearchResultInitialData,
  video: parseVideoInitialData,
  playlist: parsePlaylistInitialData,
  numbers: parseNumbers,
  playlistLastUpdateTime: parsePlaylistLastUpdateTime
};
