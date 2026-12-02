# Troubleshooting

## `Parse Error: Header overflow`

```
Parse Error: Header overflow
{ "host": "www.youtube.com", "path": "/results?search_query=…",
  "headers": { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; …) (yt-search; …)" } }
```

**Penyebab (paling mungkin).** Parser HTTP bawaan Node menolak respons yang header-nya lebih dari **16 KiB**
(`HPE_HEADER_OVERFLOW`). Respons YouTube kadang membawa blok header yang sangat besar
(banyak/besar `set-cookie`, dsb.), apalagi untuk request dengan user-agent crawler. `yt-search`
memakai `dasu` yang tidak bisa menaikkan batas itu, jadi seluruh pencarian gagal.

**Perbaikan di yts** (`src/http/client.ts`):
1. `maxHeaderSize` dinaikkan ke 1 MiB per request (tanpa flag `--max-http-header-size` global).
2. Jika parser ketat tetap menolak, request diulang sekali dengan `insecureHTTPParser`.
3. User-agent default sekarang browser biasa, bukan Googlebot; saat retry dirotasi.
4. Cookie consent (`SOCS=CAI`) dikirim supaya tidak dialihkan ke halaman consent (nilai ini belum diverifikasi langsung ke YouTube; bisa dioverride lewat opsi `cookies`).
5. Header yang tetap melebihi batas dilaporkan sebagai `YtsError` dengan `code: 'HEADER_OVERFLOW'`.

Yang sudah dites (offline, `test/http.test.ts` & `test/search.test.ts`): server lokal yang mengirim
header 40 KiB dan 20×1,8 KiB `set-cookie` — Node biasa gagal, yts berhasil.
Yang **belum** bisa dites dari sini: request langsung ke youtube.com. Jika masih gagal di server kamu:

```ts
await yts({ query, maxHeaderSize: 4 * 1024 * 1024 });
```
dan kirim isi `error.code` + `error.message` ke issue tracker.

## `HTTP_ERROR` status 429 / 403
YouTube membatasi IP (umum di VPS/datacenter). Yts mencoba ulang dengan jeda berlipat.
Solusi: kurangi frekuensi, cache hasil, pakai proxy lewat `baseUrl`, atau pakai [InnerTube](./innertube.md).

## `NO_INITIAL_DATA`
Halaman yang kembali bukan halaman hasil (consent, captcha, atau struktur berubah).
- Coba `cookies: { SOCS: '…' }` dengan cookie consent dari browser kamu.
- Coba `hl`/`gl` lain.
- Jika struktur HTML berubah: simpan HTML-nya, jalankan `yts.parse.searchResults(html)` dan buka issue.

## `PARSE_ERROR`
Ada item yang dikenali tapi semuanya gagal di-parse — biasanya YouTube mengubah struktur renderer.
Perbarui di `src/search/parsers.ts`; tambahkan fixture di `test/fixtures` dan test-nya.

## `VIDEO_UNAVAILABLE`
Video privat, dihapus, atau dibatasi region. Tidak di-retry.

## Bot: tampilkan pesan error yang berguna
```ts
catch (err) {
  const e = err as YtsError;
  reply(`❌ Gagal mencari lagu.\n› [${e.code}] ${e.message}`);
}
```
