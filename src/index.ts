/**
 * yts — YouTube search + InnerTube client in one TypeScript module.
 *
 *   • search/       fork of yt-search      (talmobi, MIT)  — scraping-based search, zero dependencies
 *   • innertube/    fork of YouTube.js     (LuanRT, MIT)   — full InnerTube client (lazy loaded)
 *
 * Maintained by Lynx decode (https://github.com/Lynxcode-id).
 */
import { search, video, playlist, parse } from './search/index.js';

export * from './search/index.js';
export { httpGet } from './http/client.js';
export type { HttpRequestOptions, HttpResponse } from './http/client.js';

export const version = '1.0.0';

/**
 * Create an InnerTube (YouTube.js) client.
 *
 * Loaded lazily, so plain `search()` users never pay for the InnerTube code
 * and do not need its dependencies (`@bufbuild/protobuf`, `meriyah`, `fflate`).
 *
 * ```ts
 * const yt = await innertube();
 * const info = await yt.getInfo('dQw4w9WgXcQ');
 * ```
 */
export async function innertube(
  ...args: Parameters<typeof import('./innertube/platform/node.js').Innertube.create>
): Promise<import('./innertube/platform/node.js').Innertube> {
  const { Innertube } = await import('./innertube/platform/node.js');
  return Innertube.create(...args);
}

/** Direct access to the whole InnerTube module (classes, parser nodes, utils). */
export const loadInnertube = () => import('./innertube/platform/node.js');

/**
 * Default export: callable like yt-search (`yts('query')`), with helpers attached.
 */
const yts = Object.assign(search, { search, video, playlist, parse, innertube, loadInnertube, version });

export default yts;
