<div align="center">

<img src="https://raw.githubusercontent.com/Lynxcode-id/picture/main/1796190181057.jpeg" alt="lynx-yts — YouTube search & InnerTube client" width="100%" />

# lynx-yts

**Pencarian YouTube + klien InnerTube dalam satu modul TypeScript.**
Gabungan fork [`yt-search`](https://github.com/talmobi/yt-search) dan [`YouTube.js`](https://github.com/LuanRT/YouTube.js).

![version](https://img.shields.io/badge/version-1.0.0-blue?style=flat-square)
![typescript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white)
![node](https://img.shields.io/badge/node-%3E%3D20-339933?style=flat-square&logo=node.js&logoColor=white)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![deps](https://img.shields.io/badge/search-0%20dependencies-brightgreen?style=flat-square)

Dikembangkan oleh **Lynx decode** · [github.com/Lynxcode-id](https://github.com/Lynxcode-id)

</div>

---

## ✨ Kenapa lynx-yts?

| | |
| --- | --- |
| 🔎 **`search()` tanpa dependency** | scraping hasil pencarian, video, dan playlist YouTube. Tidak butuh `cheerio`, `jsonpath-plus`, `dasu`. |
| 🛠️ **Fix `Parse Error: Header overflow`** | transport HTTP baru yang menerima header besar, bisa gzip/brotli, ikut redirect + cookie, ada timeout. [Detail →](./docs/troubleshooting.md) |
| 🧩 **InnerTube lengkap** | seluruh YouTube.js v18.3.0 (info video, format/stream, komentar, playlist, channel, YouTube Music, live chat, dll.) dimuat *lazy* hanya kalau dipakai. |
| 🟦 **TypeScript penuh** | hasil `search()` bertipe, error bertipe (`YtsError` dengan `code`). |
| 🔁 **Kompatibel dengan `yt-search`** | bentuk hasil sama (`videos`, `playlists`, `channels`, `live`, `all`), callback & promise sama-sama jalan. |

## 📦 Instalasi

```bash
npm install github:Lynxcode-id/lynx-yts
# atau, kalau sudah dipublish ke npm:
npm install lynx-yts
```

Butuh **Node.js ≥ 20**. Modul ini **ESM** (`import`). Dari CommonJS pakai `const { default: yts } = await import('lynx-yts')`.

## 🚀 Pemakaian cepat

```ts
import yts from 'lynx-yts';

const { videos } = await yts('about you slowed');

for (const v of videos.slice(0, 3)) {
  console.log(`${v.title} (${v.timestamp}) — ${v.author.name}`);
  console.log(v.url);
}
```

### Contoh untuk bot WhatsApp (`.play`)

```ts
import yts, { YtsError } from 'lynx-yts';

export async function play(query: string) {
  try {
    const { videos } = await yts(query);
    const top = videos[0];
    if (!top) return '❌ Lagu tidak ditemukan.';
    return `🎵 ${top.title}\n⏱️ ${top.timestamp}\n👁️ ${top.views.toLocaleString('id-ID')}\n🔗 ${top.url}`;
  } catch (err) {
    const e = err as YtsError;
    return `❌ Terjadi kesalahan saat mencari lagu.\n› Detail: [${e.code}] ${e.message}`;
  }
}
```

### Video & playlist

```ts
import { video, playlist } from 'lynx-yts';

const v = await video('e9vrfEoc8_g');                 // judul, durasi, views, author, ...
const p = await playlist('PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG'); // daftar video + info playlist
```

### InnerTube (YouTube.js)

```ts
import { innertube } from 'lynx-yts';

const yt = await innertube();
const info = await yt.getBasicInfo('dQw4w9WgXcQ');
console.log(info.basic_info.title);
```

Juga tersedia lewat sub-path: `import { Innertube } from 'lynx-yts/innertube'`.

### CLI

```bash
npx lynx-yts about you slowed          # cari
npx lynx-yts --video e9vrfEoc8_g       # metadata video
npx lynx-yts --playlist PLxxxxxxxx     # metadata playlist
npx lynx-yts lofi --json -n 5          # JSON, 5 hasil
```

## 📚 Dokumentasi

| Dokumen | Isi |
| --- | --- |
| [Memulai](./docs/getting-started.md) | instalasi, ESM/CJS, struktur hasil |
| [API `search`](./docs/search-api.md) | semua opsi, tipe hasil, error code, retry |
| [InnerTube](./docs/innertube.md) | memakai YouTube.js di dalam lynx-yts |
| [Troubleshooting](./docs/troubleshooting.md) | **Header overflow**, 429, consent, parse error |
| [Migrasi dari yt-search](./docs/migration-from-yt-search.md) | apa yang sama, apa yang berubah |
| [Arsitektur](./docs/architecture.md) | struktur folder, cara build & test, update parser |
| [Changelog](./CHANGELOG.md) | riwayat versi |

## 🧪 Development

```bash
npm install
npm test            # unit + test offline (server lokal & fixture HTML asli YouTube)
npm run typecheck
npm run build       # output ke dist/
```

## 🙏 Credit & Kontributor

lynx-yts berdiri di atas kerja **talmobi** (`yt-search`) dan **LuanRT** beserta seluruh kontributor
`YouTube.js`. Daftar lengkap ada di **[CONTRIBUTORS.md](./CONTRIBUTORS.md)**, dan rincian
perubahan yang dibuat lynx-yts ada di **[third_party/NOTICE.md](./third_party/NOTICE.md)**.

| | |
| --- | --- |
| Maintainer | **Lynx decode** — [@Lynxcode-id](https://github.com/Lynxcode-id) |
| `src/search` berasal dari | [talmobi/yt-search](https://github.com/talmobi/yt-search) (MIT) |
| `src/innertube` berasal dari | [LuanRT/YouTube.js](https://github.com/LuanRT/YouTube.js) v18.3.0 (MIT) |

## ⚠️ Disclaimer

Project ini tidak berafiliasi, didukung, atau disponsori oleh YouTube/Google. Gunakan sesuai
Ketentuan Layanan YouTube dan hukum yang berlaku. `search()` memakai scraping halaman publik,
sehingga bisa berubah sewaktu-waktu mengikuti perubahan YouTube.

## 📄 Lisensi

[MIT](./LICENSE) © 2026 Lynx decode — dengan pemberitahuan hak cipta `yt-search` dan `YouTube.js` yang tetap dipertahankan.
