import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import yts, { parse, search, YtsError } from '../src/index.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => fs.readFileSync(path.join(dir, 'fixtures', `${name}.html`), 'utf8');

/* ---------------- parsers (offline, real YouTube HTML) ---------------- */

test('playlist: no views', () => {
  const p = parse.playlist(fixture('playlist-no-views'));

  assert.equal(p.title, 'gitt');
  assert.equal(p.listId, 'PLSwcuYF4r6MJHkUVYbDAekT7j0FvZ_B4X');
  assert.equal(p.url, 'https://youtube.com/playlist?list=PLSwcuYF4r6MJHkUVYbDAekT7j0FvZ_B4X');
  assert.equal(p.videos.length, 7);
  assert.equal(p.views, 0);
  assert.equal(p.videos[0]!.duration.seconds, 60 * 25 + 17);
  assert.equal(p.videos[0]!.duration.timestamp, '25:17');
  assert.equal(p.videos[3]!.duration.seconds, 60 * 41 + 11);
  assert.equal(p.videos[3]!.duration.timestamp, '41:11');
  assert.ok(p.videos.every((v) => v.title));
  assert.equal(p.author.name, 'Jangan Dikick, pls');
  assert.equal(p.author.url, 'https://youtube.com/channel/UCLsfC1kDr0VOvwPEsACWKvA');
  assert.equal(p.image, 'https://i.ytimg.com/vi/moDdhDxzg2k/hqdefault.jpg');
  assert.equal(p.image, p.thumbnail);
});

test('playlist: updated yesterday', () => {
  const p = parse.playlist(fixture('playlist-updated-yesterday'));
  const d = new Date(Date.now() - 86_400_000);
  assert.equal(p.date, `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
});

test('search page (richGridRenderer): videos + playlists', () => {
  const { items, errors } = parse.searchResults(fixture('richGridRenderer'));
  assert.equal(errors.length, 0);

  const sts = items.find(
    (i) => i.type === 'list' && i.title.toLowerCase() === 'superman theme songs' && i.author.name === 'AJ Lelievre'
  );
  assert.ok(sts && sts.type === 'list');
  assert.equal(sts.url, 'https://youtube.com/playlist?list=PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG');
  assert.equal(sts.listId, 'PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG');
  assert.equal(sts.image, 'https://i.ytimg.com/vi/yCCq_6ankAI/hqdefault.jpg');
  assert.equal(sts.image, sts.thumbnail);
  assert.ok(Number(sts.videoCount) >= 12);

  assert.ok(items.some((i) => i.type === 'video'));
});

test('video page', () => {
  const v = parse.video(fixture('jumbled-script-tags'));
  assert.equal(v.title, 'Superman Theme');
  assert.equal(v.videoId, 'e9vrfEoc8_g');
  assert.equal(v.url, 'https://youtube.com/watch?v=e9vrfEoc8_g');
  assert.equal(v.timestamp, '4:13');
  assert.equal(v.seconds, 253);
  assert.equal(v.uploadDate, '2009-7-27');
  assert.ok(v.views > 35_000_000);
  assert.equal(v.genre, 'music');
  assert.equal(v.image, v.thumbnail);
  assert.equal(v.author.url, 'https://youtube.com/user/Redmario2569');
});

test('garbage html is rejected with a typed error', () => {
  assert.throws(
    () => parse.searchResults('<html><body>nope</body></html>'),
    (e: YtsError) => e instanceof YtsError && e.code === 'NO_INITIAL_DATA'
  );
});

/* ---------------- end to end against a local "YouTube" ---------------- */

function fakeYoutube(handler: http.RequestListener): Promise<{ url: string; hits: () => number; close: () => Promise<void> }> {
  let hits = 0;
  return new Promise((resolve) => {
    const server = http
      .createServer((req, res) => { hits++; handler(req, res); })
      .listen(0, '127.0.0.1', () => {
        const { port } = server.address() as AddressInfo;
        resolve({ url: `http://127.0.0.1:${port}`, hits: () => hits, close: () => new Promise((r) => server.close(() => r())) });
      });
  });
}

test('search() survives a response with >16 KiB of headers (the "Header overflow" bug)', async () => {
  const html = fixture('richGridRenderer');
  const srv = await fakeYoutube((req, res) => {
    assert.match(req.url ?? '', /^\/results\?search_query=about\+you\+slowed&hl=en&gl=US/);
    assert.doesNotMatch(String(req.headers['user-agent']), /Googlebot/); // browser UA by default
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('set-cookie', Array.from({ length: 20 }, (_, i) => `PREF${i}=${'z'.repeat(1800)}; Path=/`));
    res.end(html);
  });

  const r = await search({ query: 'about you slowed', baseUrl: srv.url, MAX_RETRY_ATTEMPTS: 0 });

  assert.ok(r.videos.length > 0);
  assert.ok(r.playlists.length > 0);
  assert.equal(r.lists, r.playlists);
  assert.equal(r.accounts, r.channels);
  assert.equal(r.all.length, new Set(r.all.map((x) => x.url)).size, '`all` is de-duplicated and filtered');
  await srv.close();
});

test('search() retries 5xx then succeeds, rotating user-agent', async () => {
  const html = fixture('richGridRenderer');
  const uas: string[] = [];
  const srv = await fakeYoutube((req, res) => {
    uas.push(String(req.headers['user-agent']));
    if (uas.length < 3) { res.statusCode = 503; res.end('busy'); return; }
    res.end(html);
  });

  const r = await yts({ query: 'superman', baseUrl: srv.url, RETRY_INTERVAL: 1 });

  assert.ok('videos' in r && r.videos.length > 0);
  assert.equal(srv.hits(), 3);
  assert.equal(new Set(uas).size, 3, 'a different user-agent is used on every retry');
  await srv.close();
});

test('search() does not retry hard 4xx / missing query', async () => {
  const srv = await fakeYoutube((_req, res) => { res.statusCode = 404; res.end('nf'); });
  await assert.rejects(search({ query: 'x', baseUrl: srv.url, RETRY_INTERVAL: 1 }), (e: YtsError) => e.code === 'HTTP_ERROR' && e.status === 404);
  assert.equal(srv.hits(), 1);
  await srv.close();

  await assert.rejects(search({}), (e: YtsError) => e.code === 'NO_QUERY');
});

test('callback style is still supported', async () => {
  const srv = await fakeYoutube((_req, res) => res.end(fixture('richGridRenderer')));
  const data = await new Promise((resolve, reject) =>
    search({ query: 'cb', baseUrl: srv.url }, (err, d) => (err ? reject(err) : resolve(d)))
  );
  assert.ok((data as { videos: unknown[] }).videos.length > 0);
  await srv.close();
});
