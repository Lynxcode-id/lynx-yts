# Migrasi dari `yt-search`

## Yang sama
- Bentuk hasil: `videos`, `playlists`/`lists`, `channels`/`accounts`, `live`, `all`.
- Field tiap item (`videoId`, `url`, `title`, `timestamp`, `seconds`, `views`, `author`, …).
- Promise **dan** callback.
- `search({ videoId })`, `search({ listId })`, opsi `hl`, `gl`, `sp`, `category`, `userAgent`,
  `MAX_RETRY_ATTEMPTS`, `RETRY_INTERVAL`.

## Cara ganti
```diff
- const yts = require('yt-search');
+ import yts from 'yts';
```
```diff
- const r = await yts('query');
+ const r = await yts('query');      // sama
```

## Yang berubah
| Sebelumnya | Sekarang |
| --- | --- |
| CommonJS (`require`) | ESM (`import`) — dari CJS: `await import('yts')` |
| error berupa string / `Error` acak | selalu `YtsError` (`code`, `status`, `message`) |
| satu item rusak → seluruh pencarian gagal | item rusak dilewati |
| `r.all` tidak ter-filter / tidak ter-deduplikasi | benar ter-deduplikasi |
| User-agent Googlebot | browser, dirotasi saat retry |
| `pages` / `pageEnd` (tidak pernah bekerja) | deprecated & diabaikan; paginasi lewat InnerTube |
| CLI interaktif `fzf` + skrip `mpv` | CLI `yts <query>` non-interaktif |
| fungsi internal `_parse…`, `_videoFilter`, … | `yts.parse.*`, `videoFilter`, `playlistFilter`, … |

## Tambahan baru
`video()`, `playlist()`, `innertube()`, opsi `timeout` / `maxHeaderSize` / `cookies` / `baseUrl`, tipe TypeScript.
