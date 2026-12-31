import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const WEB_DIR = fileURLToPath(new URL("../apps/web", import.meta.url));
const LIMIT_KB = { public: 350, session: 450 };

const inKb = (bytes) => Math.ceil(bytes / 1024);
const needsSession = (route) => /^\/(admin|portal|\[\.\.\.not-found\])(\/|$)/.test(route);
export const limitOf = (route) => (needsSession(route) ? LIMIT_KB.session : LIMIT_KB.public);

export function weighPages(pages, read) {
  const weights = new Map();
  const weightOf = (file) => {
    if (!weights.has(file)) weights.set(file, gzipSync(read(file)).length);
    return weights.get(file);
  };
  return pages
    .map(({ route, firstLoadChunkPaths }) => {
      if (firstLoadChunkPaths.length === 0) throw new Error(`The build lists no file of ${route}`);
      return {
        route,
        kb: inKb(firstLoadChunkPaths.reduce((total, file) => total + weightOf(file), 0)),
      };
    })
    .toSorted((a, b) => b.kb - a.kb);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (file) => readFileSync(join(WEB_DIR, file));
  const pages = weighPages(
    JSON.parse(read(".next/diagnostics/route-bundle-stats.json").toString()),
    read,
  );
  if (pages.length === 0) throw new Error("The build lists no page");

  const heavy = pages.filter(({ route, kb }) => kb > limitOf(route));
  for (const { route, kb } of heavy) {
    console.error(
      `${route} loads ${kb} KB of JavaScript, over its limit of ${limitOf(route)}. Load what the first view does not show with next/dynamic.`,
    );
  }
  if (heavy.length > 0) process.exit(1);
  for (const limit of Object.values(LIMIT_KB)) {
    const heaviest = pages.find(({ route }) => limitOf(route) === limit);
    if (heaviest) console.log(`${heaviest.route} loads ${heaviest.kb} of ${limit} KB.`);
  }
}
