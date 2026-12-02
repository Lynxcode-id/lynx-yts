/**
 * Metadata used by the vendored YouTube.js (Innertube) code.
 *
 * Upstream reads this from its own package.json; inside yts it is a plain
 * module so the vendored sources keep working without a JSON import.
 */
export default {
  name: 'yts',
  version: '1.0.0',
  homepage: 'https://github.com/Lynxcode-id/yts#readme',
  bugs: { url: 'https://github.com/Lynxcode-id/yts/issues' },
  upstream: { name: 'youtubei.js', version: '18.3.0', url: 'https://github.com/LuanRT/YouTube.js' }
} as const;
