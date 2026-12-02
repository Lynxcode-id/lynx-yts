/** Duration as returned by yts (kept compatible with yt-search). */
export interface Duration {
  toString(): string;
  seconds: number;
  timestamp: string | 0;
}

export interface Author {
  name: string;
  url: string;
}

export interface VideoResult {
  type: 'video';
  videoId: string;
  url: string;
  title: string;
  description: string;
  image: string;
  thumbnail: string;
  seconds: number;
  timestamp: string | 0;
  duration: Duration;
  ago: string;
  views: number;
  author: Author;
}

export interface LiveResult {
  type: 'live';
  videoId: string;
  url: string;
  title: string;
  description: string;
  image: string;
  thumbnail: string;
  watching: number;
  author: Author;
  status: 'LIVE' | 'UPCOMING';
  startTime?: number;
  startDate?: string;
}

export interface PlaylistResult {
  type: 'list';
  listId: string;
  url: string;
  title: string;
  image: string;
  thumbnail: string;
  videoCount: number | string;
  author: Author;
}

export interface ChannelResult {
  type: 'channel';
  name: string;
  url: string;
  baseUrl: string;
  id: string;
  title: string;
  about: string;
  image: string;
  thumbnail: string;
  videoCount: number;
  videoCountLabel: string;
  verified: boolean;
  subCount: number | undefined;
  subCountLabel: string;
}

export type SearchItem = VideoResult | LiveResult | PlaylistResult | ChannelResult;

export interface SearchResult {
  all: SearchItem[];
  videos: VideoResult[];
  live: LiveResult[];
  playlists: PlaylistResult[];
  /** alias of `playlists` */
  lists: PlaylistResult[];
  channels: ChannelResult[];
  /** alias of `channels` */
  accounts: ChannelResult[];
}

export interface VideoMetadata {
  title: string;
  description: string;
  url: string;
  videoId: string;
  seconds: number;
  timestamp: string | 0;
  duration: Duration;
  views: number;
  genre: string;
  uploadDate: string;
  ago: string;
  image: string;
  thumbnail: string;
  author: Author;
}

export interface PlaylistVideo {
  title: string;
  videoId: string;
  listId: string;
  thumbnail: string;
  duration: Duration;
  author: Author;
}

export interface PlaylistMetadata {
  title: string;
  listId: string;
  url: string;
  size: number;
  views: number;
  date: string;
  image: string;
  thumbnail: string;
  videos: PlaylistVideo[];
  alertInfo: string;
  author: Author;
}

export interface SearchOptions {
  /** text to search for */
  query?: string;
  /** alias of `query` */
  search?: string;
  /** fetch metadata of a single video instead of searching */
  videoId?: string;
  /** fetch metadata of a single playlist instead of searching */
  listId?: string;
  /** alias of `listId` */
  playlistId?: string;

  /** interface language (default `en`) */
  hl?: string;
  /** region (default `US`) */
  gl?: string;
  /** YouTube `sp` filter parameter */
  sp?: string;
  /** YouTube category (e.g. `music`) */
  category?: string;

  /** @deprecated accepted for yt-search compatibility, currently ignored (only the first page is fetched) */
  pageStart?: number;
  /** @deprecated see `pageStart` */
  pageEnd?: number;
  /** @deprecated see `pageStart` */
  pages?: number;

  /** custom user-agent (not recommended) */
  userAgent?: string;
  /** retries before giving up (default 3) */
  MAX_RETRY_ATTEMPTS?: number;
  /** base retry delay in ms (default 333, doubles every attempt) */
  RETRY_INTERVAL?: number;
  /** request timeout in ms (default 15000) */
  timeout?: number;
  /** max accepted size of the RESPONSE headers in bytes (default 1 MiB; Node's own default is 16 KiB) */
  maxHeaderSize?: number;
  /** extra cookies sent with every request, e.g. `{ SOCS: '...' }` */
  cookies?: Record<string, string>;
  /** origin used for requests (default `https://www.youtube.com`); for proxies / mirrors / tests */
  baseUrl?: string;
}

export class YtsError extends Error {
  readonly code: string;
  readonly status?: number;
  override readonly cause?: unknown;

  constructor(code: string, message: string, extra: { status?: number; cause?: unknown } = {}) {
    super(message);
    this.name = 'YtsError';
    this.code = code;
    this.status = extra.status;
    this.cause = extra.cause;
  }
}
