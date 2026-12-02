import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import { YtsError } from '../search/types.js';

/**
 * HTTP transport used by the yts search module.
 *
 * Why this exists
 * ---------------
 * yt-search used `dasu`, which sits on top of Node's default HTTP parser.
 * That parser rejects any response whose headers exceed 16 KiB with
 * `Parse Error: Header overflow` (`HPE_HEADER_OVERFLOW`). YouTube sometimes
 * answers with a very large header block (many/huge `set-cookie`, `link`,
 * `report-to` headers...), and the whole search then fails.
 *
 * The client below therefore:
 *   1. raises `maxHeaderSize` per request (no global `--max-http-header-size`),
 *   2. retries once with `insecureHTTPParser` if the strict parser still
 *      refuses the response,
 *   3. handles gzip / deflate / brotli,
 *   4. follows redirects while carrying cookies (consent redirects),
 *   5. enforces a timeout and a body-size ceiling.
 */

export const DEFAULT_MAX_HEADER_SIZE = 1024 * 1024; // 1 MiB (Node default: 16 KiB)
export const DEFAULT_TIMEOUT = 15_000;
export const MAX_BODY_BYTES = 25 * 1024 * 1024;

export interface HttpRequestOptions {
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  timeout?: number;
  maxRedirects?: number;
  maxHeaderSize?: number;
  signal?: AbortSignal;
}

export interface HttpResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
  /** final URL after redirects */
  url: string;
}

function serializeCookies(jar: Map<string, string>): string {
  return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
}

function collectCookies(jar: Map<string, string>, res: IncomingMessage): void {
  for (const line of res.headers['set-cookie'] ?? []) {
    const pair = line.split(';', 1)[0]!;
    const eq = pair.indexOf('=');
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
}

function decode(res: IncomingMessage, chunks: Buffer[]): Promise<string> {
  const raw = Buffer.concat(chunks);
  const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase().trim();

  return new Promise((resolve, reject) => {
    const done = (err: Error | null, buf?: Buffer) =>
      err ? reject(err) : resolve((buf ?? raw).toString('utf8'));

    switch (encoding) {
      case 'gzip':
      case 'x-gzip':
        return zlib.gunzip(raw, done);
      case 'deflate':
        return zlib.inflate(raw, (err, buf) => (err ? zlib.inflateRaw(raw, done) : done(null, buf)));
      case 'br':
        return zlib.brotliDecompress(raw, done);
      default:
        return done(null);
    }
  });
}

function isHeaderOverflow(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | undefined;
  return e?.code === 'HPE_HEADER_OVERFLOW' || /header overflow/i.test(e?.message ?? '');
}

function once(
  url: URL,
  jar: Map<string, string>,
  opts: HttpRequestOptions,
  insecureParser: boolean
): Promise<{ res: IncomingMessage; body: string }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'http:' ? http : https;
    const headers: Record<string, string> = { ...opts.headers };

    const cookie = serializeCookies(jar);
    if (cookie) headers['cookie'] = cookie;

    const req = lib.request(
      url,
      {
        method: 'GET',
        headers,
        maxHeaderSize: opts.maxHeaderSize ?? DEFAULT_MAX_HEADER_SIZE,
        insecureHTTPParser: insecureParser,
        signal: opts.signal
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;

        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            req.destroy(new YtsError('BODY_TOO_LARGE', `response body exceeded ${MAX_BODY_BYTES} bytes`));
            return;
          }
          chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('end', () => {
          decode(res, chunks).then((body) => resolve({ res, body }), reject);
        });
      }
    );

    req.setTimeout(opts.timeout ?? DEFAULT_TIMEOUT, () => {
      req.destroy(new YtsError('TIMEOUT', `request timed out after ${opts.timeout ?? DEFAULT_TIMEOUT}ms`));
    });
    req.on('error', reject);
    req.end();
  });
}

/**
 * GET `rawUrl` and return the decoded body.
 * Never throws for non-2xx statuses: callers decide what to do with `status`.
 */
export async function httpGet(rawUrl: string, opts: HttpRequestOptions = {}): Promise<HttpResponse> {
  const maxRedirects = opts.maxRedirects ?? 5;
  const jar = new Map<string, string>(Object.entries(opts.cookies ?? {}));

  let url = new URL(rawUrl);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    let result: { res: IncomingMessage; body: string };

    try {
      result = await once(url, jar, opts, false);
    } catch (err) {
      if (!isHeaderOverflow(err)) throw wrap(err);

      // Strict parser refused the header block: retry with the lenient one.
      try {
        result = await once(url, jar, opts, true);
      } catch (err2) {
        if (isHeaderOverflow(err2)) {
          throw new YtsError(
            'HEADER_OVERFLOW',
            `response headers exceeded ${opts.maxHeaderSize ?? DEFAULT_MAX_HEADER_SIZE} bytes`,
            { cause: err2 }
          );
        }
        throw wrap(err2);
      }
    }

    const { res, body } = result;
    collectCookies(jar, res);

    const status = res.statusCode ?? 0;
    const location = res.headers.location;

    if (status >= 300 && status < 400 && location) {
      url = new URL(location, url);
      continue;
    }

    return { status, headers: res.headers, body, url: url.toString() };
  }

  throw new YtsError('TOO_MANY_REDIRECTS', `more than ${maxRedirects} redirects for ${rawUrl}`);
}

function wrap(err: unknown): YtsError {
  if (err instanceof YtsError) return err;
  const e = err as { code?: string; message?: string; name?: string };
  if (e?.name === 'AbortError') return new YtsError('ABORTED', 'request aborted', { cause: err });
  return new YtsError('NETWORK', e?.message ?? String(err), { cause: err });
}
