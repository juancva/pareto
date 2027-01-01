// @vitest-environment node

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, it, vi } from "vitest";
import config from "../../../../../.dependency-cruiser.mjs";

const ROOT = join(__dirname, "../../../../..");

vi.setConfig({ testTimeout: 30_000 });

const allowed = {
  "packages/example/package.json": '{ "name": "@repo/example", "exports": { ".": "./index.ts" } }',
  "packages/example/index.ts": 'export { inner } from "./lib/inner";',
  "packages/example/lib/inner.ts": "export const inner = 1;",
  "packages/example/tests/fixture.ts": "export const fixture = 1;",
  "packages/example/tests/good.test.ts": 'import "../index"; import "./fixture";',
  "packages/types/database.types.ts": "export type Database = 1;",
  "node_modules/posthog-js/package.json": '{ "name": "posthog-js", "main": "index.js" }',
  "node_modules/posthog-js/index.js": "module.exports = {};",
  "node_modules/@supabase/supabase-js/package.json":
    '{ "name": "@supabase/supabase-js", "main": "index.js" }',
  "node_modules/@supabase/supabase-js/index.js": "module.exports = {};",
  "packages/db/types.ts": 'import type { SupabaseClient } from "@supabase/supabase-js";',
  "apps/web/lib/supabase/anon.ts": 'import "@supabase/supabase-js";',
  "scripts/good.mts": 'import "../packages/example/index.ts";',
  "apps/web/lib/good.tsx":
    'import "@repo/example"; import "../../../supabase/functions/_shared/brand";',
  "apps/web/lib/observability/index.ts": 'import "posthog-js";',
  "apps/web/lib/supabase/service.ts": "export const createServiceClient = 1;",
  "apps/web/lib/logging/index.ts": 'import "../supabase/service";',
  "apps/web/components/rich-text-editor.tsx": 'import "./rich-text/editor";',
  "apps/web/components/rich-text/editor.tsx": "export const Editor = 1;",
  "apps/web/components/dev-toolbar/dev-toolbar-slot.tsx": 'import "./dev-toolbar";',
  "apps/web/components/dev-toolbar/dev-toolbar.tsx": "export const DevToolbar = 1;",
  "apps/web/app/layout.tsx": 'import "@/components/dev-toolbar/dev-toolbar-slot";',
  "supabase/functions/_shared/brand.ts": "export const brand = 1;",
  "supabase/functions/one/index.ts": 'import "../_shared/brand.ts"; import "./part.ts";',
  "supabase/functions/one/part.ts": "export const part = 1;",
};

const forbidden: [rule: string, file: string, target: string, code: string][] = [
  ["no-circular", "apps/web/lib/loop.ts", "apps/web/lib/loop.ts", 'import "./loop";'],
  [
    "nothing-imports-an-app",
    "packages/types/app.ts",
    "apps/web/lib/good.tsx",
    'import "../../apps/web/lib/good";',
  ],
  [
    "nothing-imports-an-app",
    "supabase/functions/two/index.ts",
    "apps/web/lib/good.tsx",
    'import "../../../apps/web/lib/good.tsx";',
  ],
  [
    "packages-by-name",
    "apps/web/lib/database.ts",
    "packages/types/database.types.ts",
    'import type { Database } from "../../../packages/types/database.types"; export type D = Database;',
  ],
  [
    "entrypoint-boundary-from-app",
    "scripts/deep.mts",
    "packages/example/lib/inner.ts",
    'import "../packages/example/lib/inner.ts";',
  ],
  [
    "entrypoint-boundary-from-app",
    "supabase/functions/deep/index.ts",
    "packages/example/lib/inner.ts",
    'export const load = () => import("../../../packages/example/lib/inner.ts");',
  ],
  [
    "entrypoint-boundary-across-packages",
    "packages/types/deep.ts",
    "packages/example/lib/inner.ts",
    'import "../example/lib/inner";',
  ],
  [
    "packages-by-name",
    "packages/types/deep.ts",
    "packages/example/lib/inner.ts",
    'import "../example/lib/inner";',
  ],
  [
    "tests-through-entrypoints",
    "packages/example/tests/deep.test.ts",
    "packages/example/lib/inner.ts",
    'import "../lib/inner";',
  ],
  [
    "tests-through-entrypoints",
    "packages/example/lib/beside.test.ts",
    "packages/example/lib/inner.ts",
    'import "./inner";',
  ],
  [
    "tests-folder-is-private",
    "packages/example/lib/uses-fixture.ts",
    "packages/example/tests/fixture.ts",
    'import "../tests/fixture";',
  ],
  [
    "edge-functions-stay-apart",
    "supabase/functions/three/index.ts",
    "supabase/functions/one/part.ts",
    'import "../one/part.ts";',
  ],
  [
    "rich-text-by-its-entry",
    "apps/web/lib/editor.ts",
    "apps/web/components/rich-text/editor.tsx",
    'import "../components/rich-text/editor";',
  ],
  [
    "dev-toolbar-by-its-entry",
    "apps/web/lib/opens-toolbar.ts",
    "apps/web/components/dev-toolbar/dev-toolbar.tsx",
    'import "../components/dev-toolbar/dev-toolbar";',
  ],
  [
    "service-client-skips-row-security",
    "apps/web/lib/service-user.ts",
    "apps/web/lib/supabase/service.ts",
    'import "@/lib/supabase/service";',
  ],
  [
    "supabase-client-by-lib-supabase",
    "packages/hooks/client.ts",
    "node_modules/@supabase/supabase-js/index.js",
    'import { createClient } from "@supabase/supabase-js"; export const client = createClient;',
  ],
  [
    "posthog-by-observability",
    "apps/web/lib/tracker.ts",
    "node_modules/posthog-js/index.js",
    'import "posthog-js";',
  ],
];

function brokenRules() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "planted-imports-")));
  try {
    const planted = forbidden.map(([, file, , code]): [string, string] => [file, code]);
    for (const [file, code] of [...Object.entries(allowed), ...planted]) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), code);
    }
    for (const file of [".dependency-cruiser.mjs", "tsconfig.depcruise.json"]) {
      copyFileSync(join(ROOT, file), join(root, file));
    }
    mkdirSync(join(root, "apps/web/node_modules/@repo"), { recursive: true });
    symlinkSync(join(root, "packages/example"), join(root, "apps/web/node_modules/@repo/example"));

    const { scripts } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    const [, ...options] = scripts["depcruise:check"].replace("type err", "type json").split(" ");
    const { stdout, stderr } = spawnSync(join(ROOT, "node_modules/.bin/depcruise"), options, {
      cwd: root,
      encoding: "utf8",
    });
    if (!stdout.startsWith("{")) throw new Error(`dependency-cruiser did not run: ${stderr}`);
    const { summary } = JSON.parse(stdout) as {
      summary: { violations: { rule: { name: string }; from: string; to: string }[] };
    };
    return summary.violations.map(({ rule, from, to }) => `${rule.name}: ${from} -> ${to}`);
  } finally {
    rmSync(root, { recursive: true });
  }
}

const expected = forbidden.map(([rule, file, target]) => `${rule}: ${file} -> ${target}`);

it("rejects each forbidden import by the name of its rule, and none of the allowed ones", () => {
  expect(brokenRules().toSorted()).toEqual(expected.toSorted());
});

it("has a forbidden import for every rule", () => {
  const proven = new Set(forbidden.map(([rule]) => rule));
  expect(
    config.forbidden?.map(({ name }) => name).filter((name) => !proven.has(name ?? "")),
  ).toEqual([]);
});

it.each([
  "apps/web/components/rich-text",
  "apps/web/components/rich-text-editor.tsx",
  "apps/web/components/dev-toolbar/dev-toolbar-slot.tsx",
  "apps/web/lib/dev-toolbar/sign-in-as-test-user.ts",
  "apps/web/app/api/test-user-sign-in/route.ts",
  "apps/web/lib/observability",
  "apps/web/lib/supabase/service.ts",
])("a rule still guards a path that exists: %s", (path) => {
  expect(existsSync(join(ROOT, path))).toBe(true);
});
