# Changelog

## 1.0.0 — 2026-12-02

Rilis pertama **lynx-yts**, hasil penggabungan dua project:

- `yt-search` v2.13.1 (talmobi) → `src/search`
- `YouTube.js` v18.3.0 (LuanRT) → `src/innertube`

### Ditambahkan
- Satu paket TypeScript dengan entry `lynx-yts` (search) dan `lynx-yts/innertube`.
- `innertube()` / `loadInnertube()` — InnerTube dimuat lazy.
- `video()` dan `playlist()` sebagai shortcut; `YtsError` dengan `code`.
- Opsi baru: `timeout`, `maxHeaderSize`, `cookies`, `baseUrl`.
- CLI `lynx-yts`.
- Test offline: server HTTP lokal + fixture HTML YouTube.
- Dokumentasi lengkap, `CONTRIBUTORS.md`, `third_party/NOTICE.md`.

### Diperbaiki
- **`Parse Error: Header overflow`** — transport HTTP sendiri (`src/http/client.ts`) menggantikan `dasu`:
  `maxHeaderSize` 1 MiB per request, fallback parser longgar, gzip/deflate/brotli, redirect + cookie.
- User-agent Googlebot tidak lagi default; user-agent browser dirotasi saat retry.
- Satu item hasil yang gagal di-parse tidak lagi menggagalkan seluruh pencarian.
- `result.all` tidak ter-deduplikasi (`Array#slice` diberi fungsi filter) — sekarang benar.
- `callback('error: pageEnd must be a number')` tanpa `return`.
- Ekstraksi `ytInitialData` memilih JSON valid terpanjang, bukan kecocokan pertama.
- Retry tidak lagi mengulang error yang pasti gagal (404, video tidak tersedia, query kosong).

### Diubah
- Dependency `cheerio`, `jsonpath-plus`, `dasu`, `human-time`, `async.parallellimit`, `boolstring`,
  `minimist`, `node-fzf` dihapus dari modul search.
- Persistent cache InnerTube: `<project>/.cache/lynx-yts`.

### Catatan
- Opsi `pages` / `pageEnd` > 1 belum memuat halaman berikutnya (di `yt-search` upstream juga tidak
  pernah berfungsi karena token lanjutan tidak dipakai). Untuk paginasi gunakan InnerTube
  (`yt.search(...)` lalu `getContinuation()`).
