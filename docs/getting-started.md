# Memulai

## Persyaratan
- Node.js **20 atau lebih baru**
- Project bertipe ESM (`"type": "module"`) atau file `.mjs`/`.mts`

## Instalasi
```bash
npm install github:Lynxcode-id/yts
```
Bagian `search` tidak punya dependency. Dependency `@bufbuild/protobuf`, `meriyah`, dan `fflate`
hanya dipakai oleh InnerTube (ikut terinstal otomatis).

## Import
```ts
import yts, { search, video, playlist, innertube, YtsError } from 'yts';
```
`yts` (default export) = `search` + helper: `yts.video`, `yts.playlist`, `yts.innertube`, `yts.parse`, `yts.version`.

### Dari CommonJS
```js
const { default: yts } = await import('yts');
```

## Pencarian
```ts
const r = await yts('superman theme');
r.videos      // VideoResult[]
r.playlists   // PlaylistResult[]  (alias: r.lists)
r.channels    // ChannelResult[]   (alias: r.accounts)
r.live        // LiveResult[]
r.all         // gabungan semuanya (tanpa duplikat)
```

Satu `VideoResult`:
```ts
{
  type: 'video',
  videoId: 'e9vrfEoc8_g',
  url: 'https://youtube.com/watch?v=e9vrfEoc8_g',
  title: 'Superman Theme',
  description: '…',
  image: 'https://i.ytimg.com/vi/e9vrfEoc8_g/hqdefault.jpg', // = thumbnail
  seconds: 253,
  timestamp: '4:13',
  duration: { seconds: 253, timestamp: '4:13', toString() },
  ago: '17 years ago',
  views: 38891749,
  author: { name: 'Super Man', url: 'https://youtube.com/user/…' }
}
```

## Metadata satu video / playlist
```ts
const v = await video('e9vrfEoc8_g');
const p = await playlist('PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG');
// atau gaya lama:
await yts({ videoId: 'e9vrfEoc8_g' });
await yts({ listId: 'PLYh…' });
```

## Penanganan error
Semua error dari `yts` adalah `YtsError` dengan `code`:
```ts
try {
  await yts('…');
} catch (err) {
  if (err instanceof YtsError) console.log(err.code, err.status, err.message);
}
```
Daftar kode ada di [API search](./search-api.md#kode-error).

## Callback (gaya yt-search)
```ts
yts('lofi', (err, data) => { /* … */ });
```
