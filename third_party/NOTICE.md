# Third-party notices

yts is a merged fork. These are the projects it is built from, what was taken,
and what yts changed. Both upstream projects are MIT licensed; their notices
must stay with every copy of yts.

## YouTube.js — `src/innertube/`, `src/protos/`

- Author / maintainer: **LuanRT** — https://github.com/LuanRT/YouTube.js
- Forked from: `youtubei.js` **v18.3.0**
- License: MIT, Copyright (c) 2021 LuanRT — full text in
  [`youtubei.js/LICENSE`](./youtubei.js/LICENSE)
- Upstream collaborators: [`youtubei.js/COLLABORATORS.md`](./youtubei.js/COLLABORATORS.md)
- Upstream changelog: [`youtubei.js/CHANGELOG.md`](./youtubei.js/CHANGELOG.md)

Changes made by yts:

| Change | Why |
| --- | --- |
| Sources moved from `src/` to `src/innertube/`, generated protobuf code to `src/protos/` | one package, one tree; the relative imports (`../../protos/...`) keep working unchanged |
| `import packageInfo from '../../package.json'` → `../package-info.js` (`src/innertube/package-info.ts`) | no JSON import outside the package root; reports yts' own version / issue tracker |
| Persistent cache directory is now `<project>/.cache/yts` | avoid clashing with a real `youtubei.js` install |
| Loaded lazily through `innertube()` / `loadInnertube()` | `search()` users do not load (or need) InnerTube |
| Not carried over: `bundle/`, `deno.ts`, `dev-scripts/`, `examples/`, `docs/api`, `tests/`, eslint/typedoc config | not needed by the merged package; see the upstream repo |

## yt-search — `src/search/`, `src/http/`

- Author: **talmobi** <talmo.christian@gmail.com> — https://github.com/talmobi/yt-search
- Forked from: `yt-search` **v2.13.1**
- License: MIT (declared in upstream `package.json`; the source archive did not ship a
  separate LICENSE file) — upstream manifest kept in
  [`yt-search/package.upstream.json`](./yt-search/package.upstream.json)
- Test fixtures in `test/fixtures/` are the HTML pages from upstream's `test/stage/`.

Changes made by yts:

| Change | Why |
| --- | --- |
| Rewritten in TypeScript (strict), typed results and typed errors (`YtsError`) | typings, safer refactors |
| `dasu` HTTP client replaced by `src/http/client.ts` | **fixes `Parse Error: Header overflow`**, adds gzip/br, redirects + cookies, timeout |
| Googlebot user-agent no longer the default; browser UAs rotate on retries | Googlebot UA is what triggered the overflow reports |
| `cheerio` → regex based `<script>` extraction | zero dependencies |
| `jsonpath-plus` → tiny built-in JSONPath subset (`src/search/jsonpath.ts`) | zero dependencies |
| `human-time`, `minimist`, `node-fzf`, `async.parallellimit`, `boolstring` dropped | replaced by small built-ins / not needed |
| One malformed result no longer fails the whole search | upstream returned an error if *any* item failed to parse |
| `all` result list is now really de-duplicated (`slice(filter)` bug) | upstream passed the filter to `Array#slice` |
| Initial-data extraction picks the longest valid JSON candidate | upstream took the first match |
| Retry policy skips non-retriable errors (404, unavailable video, bad query) | no pointless waiting |
| CLI rewritten without `fzf`/`mpv` helpers | now `yts <query>` prints results |
