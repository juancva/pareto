import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

const SKIPPED = new Set(["node_modules", ".next", "tests"]);
const PROVIDER = /<QueryClientProvider\b[\s\S]*?<\/QueryClientProvider>/g;

function screensOf(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED.has(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return screensOf(path);
    return entry.name.endsWith(".tsx") ? [readFileSync(path, "utf8")] : [];
  });
}

function appsThatDoNotListen(appsFolder: string): string[] {
  return readdirSync(appsFolder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .filter((app) => {
      const providers = screensOf(join(appsFolder, app)).flatMap(
        (source) => source.match(PROVIDER) ?? [],
      );
      return (
        !providers.length || providers.some((provider) => !provider.includes("<LiveUpdates />"))
      );
    });
}

let planted: string;
const plant = (app: string, screen: string) => {
  const path = join(planted, app, "components/query-provider.tsx");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, screen);
};
beforeEach(() => {
  planted = mkdtempSync(join(tmpdir(), "apps-"));
});
afterEach(() => rmSync(planted, { recursive: true }));

it("mounts LiveUpdates inside the query provider of every app", () => {
  expect(appsThatDoNotListen(resolve(__dirname, "../../../.."))).toEqual([]);
});

it("finds an app that forgot it, mounted it outside or has no query provider", () => {
  plant("forgot", "<QueryClientProvider client={c}>{children}</QueryClientProvider>");
  plant("outside", "<><LiveUpdates /><QueryClientProvider>{children}</QueryClientProvider></>");
  plant("no-provider", "<main><LiveUpdates /></main>");
  plant("listens", "<QueryClientProvider>\n<LiveUpdates />\n{children}</QueryClientProvider>");

  expect(appsThatDoNotListen(planted).toSorted()).toEqual(["forgot", "no-provider", "outside"]);
});
