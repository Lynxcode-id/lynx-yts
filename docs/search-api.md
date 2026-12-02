# API `search`

```ts
search(query: string | SearchOptions): Promise<SearchResult>          // pencarian
search({ videoId }): Promise<VideoMetadata>                           // 1 video
search({ listId | playlistId }): Promise<PlaylistMetadata>            // 1 playlist
search(query, callback): void                                         // gaya callback
video(videoId, options?): Promise<VideoMetadata>
playlist(listId, options?): Promise<PlaylistMetadata>
```

## `SearchOptions`

| Opsi | Tipe | Default | Keterangan |
| --- | --- | --- | --- |
| `query` / `search` | `string` | — | kata kunci |
| `videoId` | `string` | — | ambil metadata satu video (query diabaikan) |
| `listId` / `playlistId` | `string` | — | ambil metadata satu playlist |
| `hl` | `string` | `en` | bahasa antarmuka |
| `gl` | `string` | `US` | region |
| `sp` | `string` | — | parameter filter YouTube (`sp=`) |
| `category` | `string` | — | mis. `music` |
| `userAgent` | `string` | rotasi browser | paksa satu user-agent (tidak dirotasi) |
| `MAX_RETRY_ATTEMPTS` | `number` | `3` | jumlah *retry* setelah percobaan pertama |
| `RETRY_INTERVAL` | `number` (ms) | `333` | jeda dasar, berlipat dua tiap percobaan |
| `timeout` | `number` (ms) | `15000` | timeout per request |
| `maxHeaderSize` | `number` (byte) | `1048576` | batas ukuran header respons (Node default 16 KiB) |
| `cookies` | `Record<string,string>` | `{ SOCS: 'CAI' }` | cookie tambahan (digabung dengan default) |
| `baseUrl` | `string` | `https://www.youtube.com` | origin request; untuk proxy / mirror / test |
| `pageStart`, `pageEnd`, `pages` | `number` | — | **deprecated**, diabaikan (hanya halaman pertama). Untuk paginasi pakai [InnerTube](./innertube.md) |

## Hasil

### `SearchResult`
`{ all, videos, live, playlists, lists, channels, accounts }` — `lists` = `playlists`, `accounts` = `channels`.
Tiap array sudah di-deduplikasi.

| Tipe | Field utama |
| --- | --- |
| `VideoResult` | `videoId url title description image thumbnail seconds timestamp duration ago views author` |
| `LiveResult` | `videoId url title description thumbnail watching author status ('LIVE'\|'UPCOMING') startTime? startDate?` |
| `PlaylistResult` | `listId url title image thumbnail videoCount author` |
| `ChannelResult` | `name url baseUrl id title about thumbnail videoCount videoCountLabel verified subCount subCountLabel` |

### `VideoMetadata`
`title description url videoId seconds timestamp duration views genre uploadDate ago image thumbnail author`

### `PlaylistMetadata`
`title listId url size views date image thumbnail videos[] alertInfo author`

## Retry & user-agent
- Percobaan ke-1 memakai Chrome desktop, ke-2 Safari desktop, ke-3 Googlebot, lalu berulang.
  Memberi `userAgent` mematikan rotasi.
- Yang di-retry: error jaringan, timeout, HTTP 429/5xx, halaman yang tidak bisa di-parse.
- Yang **tidak** di-retry: HTTP 4xx (selain 429), `VIDEO_UNAVAILABLE`, `PLAYLIST_ERROR`, `NO_QUERY`.
- Satu item hasil yang rusak dilewati; pencarian baru gagal jika *semua* item yang dikenali gagal di-parse.

## Kode error
`error.code` pada `YtsError`:

| Code | Arti |
| --- | --- |
| `NO_QUERY` | query kosong |
| `NETWORK` | gagal koneksi / DNS / reset |
| `TIMEOUT` | melewati `timeout` |
| `HEADER_OVERFLOW` | header respons melebihi `maxHeaderSize` (naikkan nilainya) |
| `HTTP_ERROR` | status bukan 200 (lihat `error.status`) |
| `TOO_MANY_REDIRECTS` | lebih dari 5 redirect |
| `BODY_TOO_LARGE` | body > 25 MiB |
| `NO_INITIAL_DATA` / `NO_PLAYER_DATA` | halaman tidak memuat data awal (diblokir / consent / struktur berubah) |
| `PARSE_ERROR` | item dikenali tapi gagal di-parse semua |
| `VIDEO_UNAVAILABLE` | video tidak tersedia / privat / dihapus |
| `PLAYLIST_ERROR` | playlist tidak ada / tidak bisa dilihat |
| `ABORTED` | request dibatalkan |

## Helper parsing
`yts.parse.searchResults(html)`, `.video(html)`, `.playlist(html)`, `.numbers(label)`, `.playlistLastUpdateTime(label)`
— berguna untuk test offline atau jika HTML didapat lewat cara lain.
