# Arsitektur

```
yts/
├─ src/
│  ├─ index.ts              entry: search + innertube() + export tipe
│  ├─ cli.ts                CLI `yts`
│  ├─ http/
│  │  ├─ client.ts          transport HTTP (fix Header overflow, gzip/br, redirect, cookie)
│  │  └─ user-agents.ts
│  ├─ search/               ← fork yt-search (TypeScript, 0 dependency)
│  │  ├─ index.ts           search / video / playlist, retry, filter dedup
│  │  ├─ parsers.ts         parser halaman hasil, video, playlist
│  │  ├─ jsonpath.ts        JSONPath mini (pengganti jsonpath-plus)
│  │  ├─ util.ts            durasi, angka, thumbnail, tanggal
│  │  └─ types.ts           tipe hasil, opsi, YtsError
│  ├─ innertube/            ← fork YouTube.js v18.3.0 (lazy loaded)
│  └─ protos/               protobuf (generated + .proto)
├─ test/                    node:test + fixture HTML asli YouTube
├─ docs/
└─ third_party/             lisensi & catatan perubahan project asal
```

## Alur `search()`
`search()` → `withRetry` → `searchOnce` → `fetchHtml` (`httpGet`) → `parseSearchResultInitialData`
→ filter/dedup → `SearchResult`.
Parser mencari JSON `ytInitialData` di dalam tag `<script>`, lalu mengambil nilai dengan
JSONPath mini (`$..videoRenderer`, `$..title..text`, …).

## Menambah / memperbaiki parser
1. Simpan HTML halaman yang bermasalah ke `test/fixtures/nama.html`.
2. Tulis test di `test/search.test.ts` memakai `parse.searchResults(fixture('nama'))`.
3. Ubah `src/search/parsers.ts` sampai test hijau.

## Build & test
```bash
npm install
npm run typecheck
npm test
npm run build      # dist/
```
`npm test` memakai `tsx --test` (runner bawaan Node), tidak butuh jaringan.

## Sinkron dengan upstream
- **YouTube.js**: salin `src/` baru ke `src/innertube/`, `protos/` ke `src/protos/`, ganti kembali
  import `package.json` → `../package-info.js` (lihat `third_party/NOTICE.md`), update versi di
  `src/innertube/package-info.ts` dan `third_party/NOTICE.md`.
- **yt-search**: tidak ada perubahan besar sejak v2.13.1; ikuti perubahan parsing secara manual.
