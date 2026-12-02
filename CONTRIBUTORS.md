# Kontributor & Credit

lynx-yts adalah gabungan (fork) dari dua project open-source. Tanpa kerja keras mereka,
modul ini tidak akan ada. Terima kasih. 🙏

## Maintainer lynx-yts

| Nama | Peran |
| --- | --- |
| **Lynx decode** — [@Lynxcode-id](https://github.com/Lynxcode-id) | Pengembang saat ini: penggabungan dua project, port ke TypeScript, perbaikan `Header overflow`, dokumentasi |

## Project asal

### yt-search → `src/search/`

| Nama | Kontribusi |
| --- | --- |
| **[talmobi](https://github.com/talmobi)** | Pembuat & maintainer `yt-search` (MIT) |
| [TOXIC-DEVIL](https://github.com/TOXIC-DEVIL) | PR #77 — update parsing channel (`baseUrl`, `id`, `about`, `verified`) |
| Seluruh pelapor issue & PR di [talmobi/yt-search](https://github.com/talmobi/yt-search) | Laporan bug dan patch parsing selama bertahun-tahun |

### YouTube.js → `src/innertube/` dan `src/protos/`

| Nama | Kontribusi |
| --- | --- |
| **[LuanRT](https://github.com/LuanRT)** | Pembuat & maintainer `YouTube.js` / `youtubei.js` (MIT) |
| [Wykerd](https://github.com/wykerd/) | Implementasi parser awal, banyak perbaikan bug, refactor besar |
| [MasterOfBob777](https://github.com/MasterOfBob777) | Perbaikan bug dan dukungan TypeScript |
| [patrickkfkan](https://github.com/patrickkfkan) | Refactor besar, peningkatan YouTube Music, perbaikan bug |
| [akkadaska](https://github.com/akkadaska) | Kontributor (tercantum di `package.json` upstream) |
| [Absidue](https://github.com/absidue) | Perbaikan bug, fitur baru, dukungan MPD |
| Seluruh kontributor di [LuanRT/YouTube.js](https://github.com/LuanRT/YouTube.js/graphs/contributors) | — |

Daftar asli dari upstream: [`third_party/youtubei.js/COLLABORATORS.md`](./third_party/youtubei.js/COLLABORATORS.md).

## Lisensi

Semua kode di repo ini berlisensi **MIT**. Pemberitahuan hak cipta kedua project asal
wajib ikut tersimpan di setiap salinan — lihat [`LICENSE`](./LICENSE) dan
[`third_party/NOTICE.md`](./third_party/NOTICE.md) (juga berisi daftar perubahan yang dibuat lynx-yts).

## Mau ikut berkontribusi?

1. Fork repo ini, buat branch (`git checkout -b fix/nama-perbaikan`).
2. Jalankan `npm install`, lalu `npm test` dan `npm run typecheck` sebelum commit.
3. Kirim Pull Request dengan penjelasan singkat apa yang diperbaiki.

Nama kamu akan ditambahkan ke tabel di atas. 🚀
