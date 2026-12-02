import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import type { AddressInfo } from 'node:net';
import { httpGet } from '../src/http/client.js';
import { YtsError } from '../src/search/types.js';

function serve(handler: http.RequestListener): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(() => r()))
      });
    });
  });
}

test('regression: Node default parser dies with "Header overflow" on big headers', async () => {
  const srv = await serve((_req, res) => {
    res.setHeader('x-padding', 'a'.repeat(40 * 1024)); // > 16 KiB default limit
    res.end('ok');
  });

  // plain node http (what dasu / yt-search used) fails...
  await assert.rejects(
    new Promise((resolve, reject) => {
      http.get(srv.url, (res) => { res.resume(); res.on('end', resolve); }).on('error', reject);
    }),
    (err: NodeJS.ErrnoException) => /header overflow/i.test(err.message) || err.code === 'HPE_HEADER_OVERFLOW'
  );

  // ...yts' client does not
  const res = await httpGet(srv.url);
  assert.equal(res.status, 200);
  assert.equal(res.body, 'ok');
  await srv.close();
});

test('many large set-cookie headers are accepted', async () => {
  const srv = await serve((_req, res) => {
    res.setHeader('set-cookie', Array.from({ length: 30 }, (_, i) => `c${i}=${'x'.repeat(1500)}; Path=/`));
    res.end('cookies');
  });
  const res = await httpGet(srv.url);
  assert.equal(res.body, 'cookies');
  await srv.close();
});

test('headers beyond maxHeaderSize report HEADER_OVERFLOW', async () => {
  const srv = await serve((_req, res) => {
    res.setHeader('x-padding', 'a'.repeat(200 * 1024));
    res.end('x');
  });
  await assert.rejects(
    httpGet(srv.url, { maxHeaderSize: 64 * 1024 }),
    (err: YtsError) => err instanceof YtsError && err.code === 'HEADER_OVERFLOW'
  );
  await srv.close();
});

test('decodes gzip and brotli bodies', async () => {
  const srv = await serve((req, res) => {
    const body = Buffer.from('héllo yts');
    if (req.url === '/gz') { res.setHeader('content-encoding', 'gzip'); res.end(zlib.gzipSync(body)); }
    else { res.setHeader('content-encoding', 'br'); res.end(zlib.brotliCompressSync(body)); }
  });
  assert.equal((await httpGet(`${srv.url}/gz`)).body, 'héllo yts');
  assert.equal((await httpGet(`${srv.url}/br`)).body, 'héllo yts');
  await srv.close();
});

test('follows redirects and carries cookies across hops', async () => {
  const srv = await serve((req, res) => {
    if (req.url === '/start') { res.statusCode = 302; res.setHeader('set-cookie', 'consent=1; Path=/'); res.setHeader('location', '/end'); res.end(); }
    else res.end(String(req.headers.cookie));
  });
  const res = await httpGet(`${srv.url}/start`, { cookies: { SOCS: 'CAI' } });
  assert.match(res.body, /SOCS=CAI/);
  assert.match(res.body, /consent=1/);
  await srv.close();
});

test('times out', async () => {
  const srv = await serve(() => { /* never answer */ });
  await assert.rejects(httpGet(srv.url, { timeout: 150 }), (err: YtsError) => err.code === 'TIMEOUT');
  await srv.close();
});
