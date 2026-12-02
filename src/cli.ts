#!/usr/bin/env node
import { search, video, playlist, version, type SearchOptions, type SearchResult } from './index.js';

const HELP = `yts ${version} — YouTube search from your terminal

Usage
  yts <query> [options]          search videos
  yts --video <id|url>           metadata of one video
  yts --playlist <id>            metadata of one playlist

Options
  -n, --limit <n>    number of results to print (default 10)
  --id               print only video ids
  --url              print only urls
  --json             print raw JSON
  --hl <lang>        interface language (default en)
  --gl <region>      region (default US)
  -v, --version      print version
  -h, --help         show this help
`;

function parseArgs(argv: string[]) {
  const flags: Record<string, string | true> = {};
  const rest: string[] = [];
  const takesValue = new Set(['n', 'limit', 'video', 'playlist', 'hl', 'gl']);

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('-') && a.length > 1) {
      const key = a.replace(/^-+/, '');
      flags[key] = takesValue.has(key) ? (argv[++i] ?? '') : true;
    } else rest.push(a);
  }
  return { flags, query: rest.join(' ') };
}

const videoIdFrom = (input: string) =>
  /(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/.exec(input)?.[1] ?? input;

async function main() {
  const { flags, query } = parseArgs(process.argv.slice(2));

  if (flags.h || flags.help) return void console.log(HELP);
  if (flags.v || flags.version) return void console.log(`yts ${version}`);

  const base: SearchOptions = {
    hl: typeof flags.hl === 'string' ? flags.hl : undefined,
    gl: typeof flags.gl === 'string' ? flags.gl : undefined
  };
  const json = (data: unknown) => console.log(JSON.stringify(data, null, 2));

  if (typeof flags.video === 'string') {
    const v = await video(videoIdFrom(flags.video), base);
    return flags.json ? json(v) : console.log(`${v.title}\n${v.url}\n${v.timestamp} · ${v.views.toLocaleString()} views · ${v.author.name}`);
  }

  if (typeof flags.playlist === 'string') {
    const p = await playlist(flags.playlist, base);
    return flags.json ? json(p) : console.log(`${p.title} (${p.size} videos)\n${p.url}\n` + p.videos.map((v, i) => `${i + 1}. ${v.title} (${v.duration.timestamp})`).join('\n'));
  }

  if (!query) {
    console.error('No search query given.\n\n' + HELP);
    process.exitCode = 1;
    return;
  }

  const limit = Number(flags.n ?? flags.limit ?? 10) || 10;
  const { videos } = (await search({ ...base, query })) as SearchResult;
  const shown = videos.slice(0, limit);

  if (flags.json) return json(shown);
  for (const v of shown) {
    if (flags.id) console.log(v.videoId);
    else if (flags.url) console.log(v.url);
    else console.log(`${v.title} (${v.timestamp}) | ${v.author.name} | ${v.views.toLocaleString()} views\n  ${v.url}`);
  }
}

main().catch((err: Error) => {
  console.error(`yts: ${err.message}`);
  process.exitCode = 1;
});
