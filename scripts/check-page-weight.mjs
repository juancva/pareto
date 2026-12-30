import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const WEB_DIR = fileURLToPath(new URL("../apps/web", import.meta.url));
const LIMIT_KB = 450;

const inKb = (bytes) => Math.ceil(bytes / 1024);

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

  const heavy = pages.filter(({ kb }) => kb > LIMIT_KB);
  for (const { route, kb } of heavy) {
    console.error(
      `${route} loads ${kb} KB of JavaScript, over the limit of ${LIMIT_KB}. Load what the first view does not show with next/dynamic.`,
    );
  }
  if (heavy.length > 0) process.exit(1);
  console.log(`The heaviest page, ${pages[0].route}, loads ${pages[0].kb} of ${LIMIT_KB} KB.`);
}
