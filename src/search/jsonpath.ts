/**
 * Minimal JSONPath engine.
 *
 * yt-search relied on `jsonpath-plus` for a small, fixed subset of JSONPath.
 * yts implements only that subset so the search module has zero runtime
 * dependencies:
 *
 *   $..key          recursive descent to every `key`
 *   $..a..b         chained recursive descent
 *   .key            direct child
 *   .*              every child (object values / array items)
 *   [n]             array index
 *
 * Results are returned in document (pre-order) order, same as jsonpath-plus.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

type Token =
  | { kind: 'descend'; key: string }
  | { kind: 'child'; key: string }
  | { kind: 'all' }
  | { kind: 'index'; index: number };

const TOKEN_RE = /(\.\.|\.)?(\*|[A-Za-z_$][\w$-]*)|\[(\d+)\]/y;
const cache = new Map<string, Token[]>();

function compile(path: string): Token[] {
  const hit = cache.get(path);
  if (hit) return hit;

  if (!path.startsWith('$')) throw new SyntaxError(`jsonpath: path must start with "$": ${path}`);

  const tokens: Token[] = [];
  TOKEN_RE.lastIndex = 1;

  while (TOKEN_RE.lastIndex < path.length) {
    const start = TOKEN_RE.lastIndex;
    const m = TOKEN_RE.exec(path);
    if (!m) throw new SyntaxError(`jsonpath: unsupported syntax at ${start} in: ${path}`);

    if (m[3] !== undefined) {
      tokens.push({ kind: 'index', index: Number(m[3]) });
    } else if (m[2] === '*') {
      tokens.push({ kind: 'all' });
    } else if (m[1] === '..') {
      tokens.push({ kind: 'descend', key: m[2]! });
    } else {
      tokens.push({ kind: 'child', key: m[2]! });
    }
  }

  cache.set(path, tokens);
  return tokens;
}

function isContainer(v: unknown): v is Record<string, unknown> | unknown[] {
  return typeof v === 'object' && v !== null;
}

function children(node: Json): Json[] {
  if (Array.isArray(node)) return node;
  if (isContainer(node)) return Object.values(node);
  return [];
}

/** Pre-order walk: the node itself first, then every nested container. */
function walk(node: Json, out: Json[]): void {
  if (!isContainer(node)) return;
  out.push(node);
  for (const child of children(node)) walk(child, out);
}

function step(nodes: Json[], token: Token): Json[] {
  const next: Json[] = [];

  for (const node of nodes) {
    switch (token.kind) {
      case 'child':
        if (isContainer(node) && !Array.isArray(node) && Object.hasOwn(node, token.key))
          next.push(node[token.key]);
        break;

      case 'index':
        if (Array.isArray(node) && token.index < node.length) next.push(node[token.index]);
        break;

      case 'all':
        next.push(...children(node));
        break;

      case 'descend': {
        const scope: Json[] = [];
        walk(node, scope);
        for (const candidate of scope) {
          if (!Array.isArray(candidate) && Object.hasOwn(candidate, token.key))
            next.push(candidate[token.key]);
        }
        break;
      }
    }
  }

  return next;
}

/** All values matching `path`. */
export function query(json: Json, path: string): Json[] {
  let nodes: Json[] = [json];
  for (const token of compile(path)) {
    nodes = step(nodes, token);
    if (nodes.length === 0) break;
  }
  return nodes;
}

/** First value matching `path` (or `undefined`). */
export function value(json: Json, path: string): Json {
  return query(json, path)[0];
}
