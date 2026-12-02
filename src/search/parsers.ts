import { query, value, type Json } from './jsonpath.js';
import {
  YT,
  absoluteUrl,
  between,
  findLine,
  getScripts,
  humanTime,
  msToTimestamp,
  normalizeThumbnail,
  parseDuration,
  parseNumbers,
  parsePlaylistLastUpdateTime,
  parseSubCountLabel,
  stripControlChars,
  toInternalDateString
} from './util.js';
import {
  YtsError,
  type ChannelResult,
  type LiveResult,
  type PlaylistMetadata,
  type PlaylistResult,
  type PlaylistVideo,
  type SearchItem,
  type VideoMetadata,
  type VideoResult
} from './types.js';

const joined = (json: Json, path: string): string => query(json, path).join('');
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

/* ------------------------------------------------------------------ */
/* initial data extraction                                             */
/* ------------------------------------------------------------------ */

function scriptBodies(html: string): string[] {
  return [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map((m) => m[1] ?? '');
}

/**
 * Find every JSON blob that follows a `ytInitialData` mention, longest first.
 * (yt-search took the first match, which can be a tiny unrelated object when
 * the page has several scripts mentioning `ytInitialData`.)
 */
function initialDataCandidates(html: string): string[] {
  const re = /{.*}/;
  const found: string[] = [];

  const div = /<div\b[^>]*\bid=["']initial-data["'][^>]*>([\s\S]*?)<\/div\s*>/i.exec(html);
  const fromDiv = div?.[1] ? re.exec(div[1]) : null;
  if (fromDiv) found.push(fromDiv[0]);

  for (const script of scriptBodies(html)) {
    for (const rawLine of script.split('\n')) {
      let line = rawLine;
      let i: number;
      while ((i = line.indexOf('ytInitialData')) >= 0) {
        line = line.slice(i + 'ytInitialData'.length);
        const m = re.exec(line);
        if (m) found.push(m[0]);
      }
    }
  }

  return found.sort((a, b) => b.length - a.length);
}

function parseFirstValidJson(candidates: string[]): Json | undefined {
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      /* try next */
    }
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* search results                                                      */
/* ------------------------------------------------------------------ */

export interface ParsedSearchPage {
  items: SearchItem[];
  /** items that matched a known renderer but could not be parsed */
  errors: Error[];
  continuation?: string;
}

export function parseSearchResultInitialData(html: string): ParsedSearchPage {
  const json = parseFirstValidJson(initialDataCandidates(html));

  if (json === undefined) {
    throw new YtsError('NO_INITIAL_DATA', 'could not find initial data in the html document');
  }

  const items: Json[] = query(json, '$..itemSectionRenderer..contents.*');
  // newer richGridRenderer structure
  items.push(...query(json, '$..primaryContents..contents.*'));

  const results: SearchItem[] = [];
  const errors: Error[] = [];

  for (const item of items) {
    const hasList =
      value(item, '$..compactPlaylistRenderer') ||
      value(item, '$..playlistRenderer') ||
      query(
        item,
        '$..lockupViewModel..metadata..metadataRows[0]..metadataParts[1]..text.content'
      ).includes('Playlist');

    const hasChannel = value(item, '$..compactChannelRenderer') || value(item, '$..channelRenderer');
    const hasVideo = value(item, '$..compactVideoRenderer') || value(item, '$..videoRenderer');

    const listId = hasList && value(item, '$..watchEndpoint..playlistId');
    const channelId = hasChannel && value(item, '$..channelId');
    const videoId = hasVideo && value(item, '$..videoId');

    const watchingLabel = joined(item, '$..viewCountText..text');

    const isUpcoming =
      joined(item, '$..thumbnailOverlayTimeStatusRenderer..style').toUpperCase().trim() === 'UPCOMING';

    const isLive =
      watchingLabel.includes('watching') ||
      joined(item, '$..badges..label').toUpperCase().trim() === 'LIVE NOW' ||
      joined(item, '$..thumbnailOverlayTimeStatusRenderer..text').toUpperCase().trim() === 'LIVE' ||
      isUpcoming;

    let type: 'video' | 'channel' | 'list' | 'live' | 'unknown' = 'unknown';
    if (videoId) type = 'video';
    if (channelId) type = 'channel';
    if (listId) type = 'list';
    if (isLive) type = 'live';

    try {
      let result: SearchItem | undefined;

      switch (type) {
        case 'video':
          result = parseVideoItem(item, str(videoId));
          break;
        case 'list':
          result = parsePlaylistItem(item, str(listId));
          break;
        case 'channel':
          result = parseChannelItem(item);
          break;
        case 'live':
          result = parseLiveItem(item, str(videoId));
          break;
      }

      if (result) results.push(result);
    } catch (err) {
      errors.push(err instanceof Error ? err : new Error(String(err)));
    }
  }

  const continuation = value(json, '$..continuation');

  return { items: results, errors, continuation: typeof continuation === 'string' ? continuation : undefined };
}

function thumbnailOf(item: Json, extra: string[] = []): string {
  const paths = [...extra, '$..thumbnail..url', '$..thumbnails..url', '$..thumbnails'];
  for (const p of paths) {
    const t = normalizeThumbnail(value(item, p));
    if (t) return t;
  }
  return '';
}

function descriptionOf(item: Json): string {
  return (
    joined(item, '$..detailedMetadataSnippets..snippetText..text') ||
    joined(item, '$..description..text') ||
    joined(item, '$..descriptionSnippet..text')
  );
}

function parseVideoItem(item: Json, videoId: string): VideoResult {
  const thumbnail = thumbnailOf(item);

  const title = str(value(item, '$..title..text') || value(item, '$..title..simpleText'));
  const authorName = str(value(item, '$..shortBylineText..text') || value(item, '$..longBylineText..text'));
  const authorUrl = value(item, '$..shortBylineText..url') || value(item, '$..longBylineText..url');

  const agoText = str(value(item, '$..publishedTimeText..text') || value(item, '$..publishedTimeText..simpleText'));

  const viewCountText = str(
    value(item, '$..viewCountText..text') || value(item, '$..viewCountText..simpleText') || '0'
  );
  const views = Number(viewCountText.split(/\s+/)[0]!.split(/[,.]/).join('').trim());

  const lengthText = str(value(item, '$..lengthText..text') || value(item, '$..lengthText..simpleText'));
  const duration = parseDuration(lengthText || '0:00');

  return {
    type: 'video',
    videoId,
    url: `${YT}/watch?v=${videoId}`,
    title: title.trim(),
    description: descriptionOf(item),
    image: thumbnail,
    thumbnail,
    seconds: Number(duration.seconds),
    timestamp: duration.timestamp,
    duration,
    ago: agoText,
    views,
    author: { name: authorName, url: absoluteUrl(authorUrl) }
  };
}

function parsePlaylistItem(item: Json, listId: string): PlaylistResult {
  const thumbnail = thumbnailOf(item, ['$..primaryThumbnail..url']);

  const title = str(
    value(item, '$..metadata..title..content') ||
      value(item, '$..title..text') ||
      value(item, '$..title..simpleText')
  );

  const authorName =
    str(
      value(item, '$..metadataParts[0]..text..content') ||
        value(item, '$..shortBylineText..text') ||
        value(item, '$..longBylineText..text') ||
        value(item, '$..shortBylineText..simpleText') ||
        value(item, '$..longBylineText..simpleText')
    ) || 'YouTube';

  const authorUrl =
    str(
      value(item, '$..metadataParts[0]..url') ||
        value(item, '$..shortBylineText..url') ||
        value(item, '$..longBylineText..url')
    ) || '';

  const videoCountLabel = value(item, '$..overlays..thumbnailBadges..text');

  const videoCount =
    value(item, '$..videoCountShortText..text') ||
    value(item, '$..videoCountText..text') ||
    value(item, '$..videoCountShortText..simpleText') ||
    value(item, '$..videoCountText..simpleText') ||
    value(item, '$..thumbnailText..text') ||
    value(item, '$..thumbnailText..simpleText');

  return {
    type: 'list',
    listId,
    url: `${YT}/playlist?list=${listId}`,
    title: title.trim(),
    image: thumbnail,
    thumbnail,
    videoCount: Number(parseNumbers(videoCountLabel)[0]) || videoCount,
    author: { name: authorName, url: absoluteUrl(authorUrl) }
  };
}

function parseChannelItem(item: Json): ChannelResult {
  const thumbnail = thumbnailOf(item);

  const title = str(
    value(item, '$..title..text') || value(item, '$..title..simpleText') || value(item, '$..displayName..text')
  );

  const channelId = str(value(item, '$..channelRenderer..channelId') || '');

  const authorName = str(
    value(item, '$..shortBylineText..text') ||
      value(item, '$..longBylineText..text') ||
      value(item, '$..displayName..text') ||
      value(item, '$..displayName..simpleText')
  );

  const about = joined(item, '$..channelRenderer..descriptionSnippet..text');

  let videoCountLabel = str(
    value(item, '$..videoCountText..simpleText') ||
      value(item, '$..videoCountText..label') ||
      value(item, '$..videoCountText..text') ||
      '0'
  );

  const verifiedLabel = str(
    value(item, '$..channelRenderer..ownerBadges..style') ||
      value(item, '$..channelRenderer..ownerBadges..tooltip') ||
      value(item, '$..channelRenderer..ownerBadges..label') ||
      ''
  );
  const verified = verifiedLabel.toLowerCase().trim().search(/[\s_]?verified/) >= 0;

  let subCountLabel = str(
    value(item, '$..subscriberCountText..simpleText') || value(item, '$..subscriberCountText..text') || '0'
  );

  // subscriberCountText may hold the @handle while videoCountText holds the sub count
  // https://github.com/talmobi/yt-search/issues/71
  if (subCountLabel.indexOf('subscribe') < 1 && videoCountLabel.indexOf('subscribe') > 0) {
    subCountLabel = videoCountLabel;
    videoCountLabel = '-1';
  }

  subCountLabel = subCountLabel.split(/\s+/).filter((w) => /\d/.test(w))[0] ?? subCountLabel;

  const baseUrl = str(
    value(item, '$..navigationEndpoint..url') ||
      value(item, '$..browseEndpoint..canonicalBaseUrl') ||
      value(item, '$..browseEndpoint..url') ||
      '/user/' + title
  );

  return {
    type: 'channel',
    name: authorName,
    url: YT + baseUrl,
    baseUrl,
    id: channelId,
    title: title.trim(),
    about,
    image: thumbnail,
    thumbnail,
    videoCount: Number(parseNumbers(videoCountLabel)[0]),
    videoCountLabel,
    verified,
    subCount: parseSubCountLabel(subCountLabel),
    subCountLabel
  };
}

function parseLiveItem(item: Json, videoId: string): LiveResult {
  const thumbnail = thumbnailOf(item);

  const title = str(value(item, '$..title..text') || value(item, '$..title..simpleText'));
  const authorName = str(value(item, '$..shortBylineText..text') || value(item, '$..longBylineText..text'));
  const authorUrl = value(item, '$..shortBylineText..url') || value(item, '$..longBylineText..url');

  const watchingLabel = joined(item, '$..viewCountText..text') || joined(item, '$..viewCountText..simpleText') || '0';
  const watching = Number(watchingLabel.split(/\s+/)[0]!.split(/[,.]/).join('').trim());

  const scheduledEpoch = value(item, '$..upcomingEventData..startTime');
  const scheduledTime: number | undefined = scheduledEpoch
    ? Date.now() > scheduledEpoch
      ? scheduledEpoch * 1000
      : scheduledEpoch
    : undefined;

  const result: LiveResult = {
    type: 'live',
    videoId,
    url: `${YT}/watch?v=${videoId}`,
    title: title.trim(),
    description: descriptionOf(item),
    image: thumbnail,
    thumbnail,
    watching,
    author: { name: authorName, url: absoluteUrl(authorUrl) },
    status: 'LIVE'
  };

  if (scheduledTime) {
    result.startTime = scheduledTime;
    result.startDate = toInternalDateString(scheduledTime);
    result.status = 'UPCOMING';
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* single video                                                        */
/* ------------------------------------------------------------------ */

function parseVideoTitle(idata: Json): string {
  const t =
    joined(idata, '$..videoPrimaryInfoRenderer.title..text') ||
    joined(idata, '$..videoPrimaryInfoRenderer.title..simpleText') ||
    joined(idata, '$..videoPrimaryRenderer.title..text') ||
    joined(idata, '$..videoPrimaryRenderer.title..simpleText') ||
    str(value(idata, '$..title..text')) ||
    str(value(idata, '$..title..simpleText'));

  return stripControlChars(t);
}

export function parseVideoInitialData(html: string): VideoMetadata {
  const scripts = getScripts(html);

  const initialData = between(findLine(/ytInitialData.*=\s*{/, scripts), '{', '}');
  if (!initialData) throw new YtsError('NO_INITIAL_DATA', 'could not find initial data in the html document');

  const initialPlayerData = between(findLine(/ytInitialPlayerResponse.*=\s*{/, scripts), '{', '}');
  if (!initialPlayerData) throw new YtsError('NO_PLAYER_DATA', 'could not find initial player data in the html document');

  const idata: Json = JSON.parse(initialData);
  const ipdata: Json = JSON.parse(initialPlayerData);

  const videoId = value(idata, '$..currentVideoEndpoint..videoId');
  if (!videoId) throw new YtsError('VIDEO_UNAVAILABLE', 'video unavailable');

  if (value(ipdata, '$..status') === 'ERROR' || value(ipdata, '$..reason') === 'Video unavailable') {
    throw new YtsError('VIDEO_UNAVAILABLE', 'video unavailable');
  }

  const description =
    joined(idata, '$..detailedMetadataSnippets..snippetText..text') ||
    joined(idata, '$..description..text') ||
    joined(ipdata, '$..description..simpleText') ||
    joined(ipdata, '$..microformat..description..simpleText') ||
    joined(ipdata, '$..videoDetails..shortDescription');

  const authorName = str(value(idata, '$..owner..title..text') || value(idata, '$..owner..title..simpleText'));
  const authorUrl = value(idata, '$..owner..navigationEndpoint..url') || value(idata, '$..owner..title..url');

  const thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const seconds = Number(value(ipdata, '$..videoDetails..lengthSeconds'));
  const duration = parseDuration(msToTimestamp(seconds * 1000));

  const uploadDate = value(idata, '$..uploadDate') || value(idata, '$..dateText..simpleText');
  const ago = uploadDate ? humanTime(new Date(uploadDate)) : '';

  return {
    title: parseVideoTitle(idata),
    description,
    url: `${YT}/watch?v=${videoId}`,
    videoId,
    seconds: Number(duration.seconds),
    timestamp: duration.timestamp,
    duration,
    views: Number(value(ipdata, '$..videoDetails..viewCount')),
    genre: str(value(ipdata, '$..category')).toLowerCase(),
    uploadDate: uploadDate ? toInternalDateString(uploadDate) : '',
    ago,
    image: thumbnail,
    thumbnail,
    author: { name: authorName, url: absoluteUrl(authorUrl) }
  };
}

/* ------------------------------------------------------------------ */
/* playlist                                                            */
/* ------------------------------------------------------------------ */

export function parsePlaylistInitialData(html: string): PlaylistMetadata {
  const scripts = getScripts(html);

  const jsonString = /ytInitialData.*=\s*({.*});/.exec(scripts)?.[1];
  if (!jsonString) throw new YtsError('NO_INITIAL_DATA', 'failed to parse ytInitialData json data');

  const json: Json = JSON.parse(jsonString);

  // errors (non-existing / unviewable playlist)
  const alert = value(json, '$..alerts..alertRenderer');
  if (alert && typeof alert.type === 'string' && alert.type.toLowerCase() === 'error') {
    let text = 'playlist error, not found?';
    if (typeof alert.text === 'object') text = query(alert.text, '$..text').join('');
    if (typeof alert.text === 'string') text = alert.text;
    throw new YtsError('PLAYLIST_ERROR', 'playlist error: ' + text);
  }

  let alertInfo = '';
  for (const val of query(json, '$..alerts..text')) {
    if (typeof val === 'string') alertInfo += val;
    if (typeof val === 'object' && val) {
      const simple = value(val, '$..simpleText');
      if (simple) alertInfo += simple;
    }
  }

  const canonical = str(value(json, '$..microformat..urlCanonical'));
  const listId = canonical.split('=')[1] ?? '';

  let viewCount = 0;
  try {
    const label = str(value(json, '$..sidebar.playlistSidebarRenderer.items[0]..stats[1].simpleText'));
    viewCount = label.toLowerCase() === 'no views' ? 0 : Number(label.match(/\d+/g)!.join(''));
  } catch {
    /* ignore */
  }

  const sizeLabel =
    str(value(json, '$..sidebar.playlistSidebarRenderer.items[0]..stats[0].simpleText')) ||
    joined(json, '$..sidebar.playlistSidebarRenderer.items[0]..stats[0]..text');
  const size = Number(sizeLabel.match(/\d+/g)?.join('') ?? 0);

  const list: Json[] = query(json, '$..playlistVideoListRenderer..contents')[0] ?? [];

  const videos: PlaylistVideo[] = [];

  for (const item of list) {
    if (!item.playlistVideoRenderer) continue;

    const duration = parseDuration(
      str(
        value(item, '$..lengthText..simpleText') ||
          value(item, '$..thumbnailOverlayTimeStatusRenderer..simpleText') ||
          joined(item, '$..lengthText..text') ||
          joined(item, '$..thumbnailOverlayTimeStatusRenderer..text')
      )
    );

    videos.push({
      title: str(value(item, '$..title..simpleText') || value(item, '$..title..text') || joined(item, '$..title..text')),
      videoId: str(value(item, '$..videoId')),
      listId,
      thumbnail: thumbnailOf(item),
      duration,
      author: {
        name: str(value(item, '$..shortBylineText..runs[0]..text')),
        url: absoluteUrl(value(item, '$..shortBylineText..runs[0]..url'))
      }
    });
  }

  const playlistThumbnail =
    normalizeThumbnail(value(json, '$..microformat..thumbnail..url')) ||
    normalizeThumbnail(value(json, '$..microformat..thumbnails..url')) ||
    normalizeThumbnail(value(json, '$..microformat..thumbnails')) ||
    videos[0]?.thumbnail ||
    '';

  const dateLabel =
    str(value(json, '$..sidebar.playlistSidebarRenderer.items[0]..stats[2]..simpleText')) ||
    joined(json, '$..sidebar.playlistSidebarRenderer.items[0]..stats[2]..text');

  return {
    title: str(value(json, '$..microformat..title')),
    listId,
    url: `${YT}/playlist?list=${listId}`,
    size,
    views: viewCount,
    date: parsePlaylistLastUpdateTime(dateLabel),
    image: playlistThumbnail,
    thumbnail: playlistThumbnail,
    videos,
    alertInfo,
    author: {
      name: str(value(json, '$..videoOwner..title..runs[0]..text')),
      url: absoluteUrl(value(json, '$..videoOwner..navigationEndpoint..url'))
    }
  };
}
