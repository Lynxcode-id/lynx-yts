/**
 * Browser-like user-agents used by yts.
 *
 * yt-search forced a Googlebot user-agent for every request. Besides being
 * fragile (YouTube serves different markup / headers to crawlers) it is the
 * UA that triggered the `Header overflow` failures in the wild. yts defaults
 * to a regular desktop browser and keeps Googlebot only as a last-resort
 * fallback.
 */
export const CHROME_DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const SAFARI_DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15';

export const GOOGLEBOT =
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

/** Order in which user-agents are tried across retries. */
export const USER_AGENT_ROTATION = [CHROME_DESKTOP, SAFARI_DESKTOP, GOOGLEBOT] as const;
