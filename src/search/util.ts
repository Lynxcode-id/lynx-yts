import type { Duration } from './types.js';

export const YT = 'https://youtube.com';

/** `https://youtube.com` + path, or an empty string when there is no path. */
export function absoluteUrl(path: unknown): string {
  return typeof path === 'string' && path ? YT + path : '';
}

/**
 * Parse labels like `Duration: 2:27` or `Kesto: 1.07.54`.
 */
export function parseDuration(timestampText: string): Duration {
  const words = timestampText.split(/\s+/);
  const lastWord = words[words.length - 1] ?? '';

  // keep only ":", "." and digits
  let timestamp = lastWord.replace(/[^:.\d]/g, '');

  if (!timestamp) {
    return { toString: () => words[0] ?? '', seconds: 0, timestamp: 0 };
  }

  // trailing junk that is not a digit
  while (timestamp.length > 0 && /\D/.test(timestamp[timestamp.length - 1]!)) {
    timestamp = timestamp.slice(0, -1);
  }

  timestamp = timestamp.replace(/\./g, ':');

  const parts = timestamp.split(/[:.]/);

  let seconds = 0;
  let exp = 0;
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i]!;
    if (part.length <= 0) continue;
    const n = parseInt(part.replace(/\D/g, ''), 10);
    seconds += n * (exp > 0 ? Math.pow(60, exp) : 1);
    exp++;
    if (exp > 2) break;
  }

  const ts = timestamp;
  return { toString: () => `${seconds} seconds (${ts})`, seconds, timestamp: ts };
}

/**
 * `"102M subscribers"` -> `102_000_000`, `"5.33m subscribers"` -> `5_330_000`.
 */
export function parseSubCountLabel(label: string | undefined): number | undefined {
  if (!label) return undefined;

  const word = label
    .split(/\s+/)
    .filter((w) => /\d/.test(w))[0]
    ?.toLowerCase();
  if (!word) return undefined;

  const m = word.match(/\d+(\.\d+)?/);
  if (!m?.[0]) return undefined;

  const num = Number(m[0]);
  if (word.includes('m')) return num * 1_000_000;
  if (word.includes('k')) return num * 1_000;
  return num;
}

/**
 * Every number found in a label: `"312 videos -10k dollars"` -> `[312, -10000]`.
 */
export function parseNumbers(label: string | undefined | null): number[] {
  if (!label) return [];

  const results: number[] = [];

  for (const word of label.split(/\s+/).filter((w) => /\d/.test(w)).map((w) => w.toLowerCase())) {
    const m = word.match(/-?\d+(\.\d+)?/);
    if (!m?.[0]) continue;

    let num = Number(m[0]);
    if (word.includes('m')) num *= 1_000_000;
    if (word.includes('k')) num *= 1_000;
    results.push(num);
  }

  return results;
}

/** Pick a good thumbnail url (https, no query string, hq variant). */
export function normalizeThumbnail(thumbnails: unknown): string | undefined {
  if (!thumbnails) return undefined;

  if (typeof thumbnails !== 'string') {
    if (Array.isArray(thumbnails) && thumbnails.length) return normalizeThumbnail(thumbnails[0]);
    return undefined;
  }

  let t = thumbnails.split('?')[0]!;
  t = t.split('/default.jpg').join('/hqdefault.jpg');
  t = t.split('/default.jpeg').join('/hqdefault.jpeg');

  if (t.startsWith('//')) return 'https://' + t.slice(2);
  return t.split('http://').join('https://');
}

/** `253000` -> `"4:13"` */
export function msToTimestamp(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor(ms / 60_000) % 60;
  const s = Math.floor(ms / 1000) % 60;

  let t = '';
  if (h) t += h + ':';
  if (h && String(m).length < 2) t += '0';
  t += m + ':';
  if (String(s).length < 2) t += '0';
  t += s;
  return t;
}

/** `Y-M-D` (month and day are NOT zero padded: kept compatible with yt-search). */
export function toInternalDateString(date: Date | string | number): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

const DAY_MS = 86_400_000;

/**
 * `"Last updated on Jun 25, 2018"`, `"Updated 2 days ago"`,
 * `"Updated yesterday"`, `"Viimeksi päivitetty 25.6.2018"`.
 */
export function parsePlaylistLastUpdateTime(label: string): string {
  try {
    const words = label.toLowerCase().trim().split(/[\s.-]+/);

    const last = words[words.length - 1];
    if (last === 'yesterday') {
      const d = new Date(Date.now() - DAY_MS);
      if (!Number.isNaN(d.getTime())) return toInternalDateString(d);
    }

    if (words.length >= 2 && words[0] === 'updated' && words[2]?.slice(0, 3) === 'day') {
      const d = new Date(Date.now() - DAY_MS * Number(words[1]));
      if (!Number.isNaN(d.getTime())) return toInternalDateString(d);
    }

    for (let i = 0; i < words.length; i++) {
      const slice = words.slice(i);
      const a = new Date(slice.join(' '));
      const b = new Date(slice.reverse().join(' '));

      if (!Number.isNaN(a.getTime())) return toInternalDateString(a);
      if (!Number.isNaN(b.getTime())) return toInternalDateString(b);
    }

    return '';
  } catch {
    return '';
  }
}

const AGO_UNITS: Array<[string, number]> = [
  ['year', 365 * DAY_MS],
  ['month', 30 * DAY_MS],
  ['week', 7 * DAY_MS],
  ['day', DAY_MS],
  ['hour', 3_600_000],
  ['minute', 60_000],
  ['second', 1000]
];

/** `new Date(...)` -> `"10 years ago"` (replacement for the `human-time` package). */
export function humanTime(date: Date): string {
  const diff = Date.now() - date.getTime();
  if (!Number.isFinite(diff)) return '';

  for (const [unit, ms] of AGO_UNITS) {
    const n = Math.floor(diff / ms);
    if (n >= 1) return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  }
  return 'just now';
}

/** Text of every `<script>` tag, concatenated (replacement for cheerio). */
export function getScripts(html: string): string {
  let buffer = '';
  for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    if (m[1]) buffer += m[1] + '\n';
  }
  return buffer;
}

/** First line of `text` matching `regex`. */
export function findLine(regex: RegExp, text: string): string {
  for (const line of text.split('\n')) {
    if (regex.test(line)) return line;
  }
  return '';
}

/** Slice from the first `start` to the last `end` (inclusive). */
export function between(text: string, start: string, end: string): string {
  const i = text.indexOf(start);
  const j = text.lastIndexOf(end);
  if (i < 0 || j < 0) return '';
  return text.slice(i, j + 1);
}

/** Strip control / zero-width characters. */
export function stripControlChars(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u001F\u007F-\u009F​]/g, '');
}
