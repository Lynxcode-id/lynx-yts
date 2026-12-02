# InnerTube (YouTube.js)

`src/innertube` adalah fork **YouTube.js v18.3.0** (LuanRT, MIT). Dokumentasi lengkap API-nya ada di
<https://ytjs.dev>; semua class/method yang sama tersedia di sini.

## Membuat klien
```ts
import { innertube } from 'yts';

const yt = await innertube();               // = Innertube.create()
const yt2 = await innertube({ lang: 'id', location: 'ID' });
```
Atau langsung:
```ts
import { Innertube, UniversalCache } from 'yts/innertube';
const yt = await Innertube.create({ cache: new UniversalCache(true) });
```
Dimuat *lazy* (`import()` dinamis) — memanggil `search()` biasa tidak memuat kode ini.

## Contoh
```ts
const yt = await innertube();

// info video
const info = await yt.getBasicInfo('dQw4w9WgXcQ');
console.log(info.basic_info.title, info.basic_info.duration);

// pencarian + paginasi (pengganti pages/pageEnd)
let page = await yt.search('lofi hip hop');
console.log(page.results?.length);
if (page.has_continuation) page = await page.getContinuation();

// playlist & channel
const pl = await yt.getPlaylist('PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG');
const ch = await yt.getChannel('UCuAXFkgsw1L7xaCfnd5JJOw');

// komentar
const comments = await yt.getComments('dQw4w9WgXcQ');
```

## Cache
Cache persisten (`UniversalCache(true)`) disimpan di `<project>/.cache/yts`
(upstream memakai `.cache/youtubei.js`).

## Memperbarui parser
YouTube sering mengubah struktur data. Panduan upstream untuk menambah/ubah node parser:
[`innertube-updating-the-parser.md`](./innertube-updating-the-parser.md).
Kode protobuf (`src/protos/generated`) sudah ter-generate; sumber `.proto` ada di `src/protos/misc` dan `src/protos/youtube`.

## Catatan
- Versi paket yang dilaporkan InnerTube adalah versi **yts**, bukan versi upstream.
- Session/cache lama dari `youtubei.js` tidak dipakai ulang (nama folder cache berbeda).
