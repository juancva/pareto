// @vitest-environment node
import { RuleTester } from "oxlint/plugins-dev";
import { describe, expect, it } from "vitest";

import { noComments } from "../../../../../scripts/oxlint/no-comments.mjs";
import { lintPlanted } from "./lint-planted";

const accepted = [
  "const url = 'https://example.com';",
  "#!/usr/bin/env node\nrun();",
  "// oxlint-disable-next-line no-console -- the CLI prints its result\nconsole.log(1);",
  "/* oxlint-disable no-console, no-alert -- the CLI prints its result */\nconsole.log(1);",
  "// @ts-expect-error the fixture is partial\nrun();",
  "// @vitest-environment node",
  "// prettier-ignore\nrun();",
  "// deno-lint-ignore no-explicit-any\nrun();",
  "// realtime: skipped: the page is static: authorized by Ana on 2026-01-31\nrun();",
  {
    filename: "tool.mjs",
    code: "/** @type {import('next').NextConfig} */\nexport default {};",
  },
];

const rejected = [
  "// Increment the counter\nrun();",
  "// WHY: the vendor retries\nrun();",
  "/* WHY: the vendor retries */\nrun();",
  "/** Runs the job. */\nrun();",
  "// global state lives here\nrun();",
  "// exported for tests\nrun();",
  "// oxlint does not like this\nrun();",
  "// eslint-disable-next-line no-console -- the CLI prints its result\nconsole.log(1);",
  "// prettier-ignore because it looks nicer\nrun();",
  "// @ts-expect-errors are fun\nrun();",
  "// realtime: skipped\nrun();",
  "// realtime: skipped: the page is static\nrun();",
  "// realtime: skipped: the page is static: authorized by Ana\nrun();",
  "// realtime: skipped: the page is static: authorized by Ana on Monday\nrun();",
  "// @type {string}\nrun();",
  { filename: "tool.ts", code: "/** @type {string} */\nexport const a = 1;" },
  { filename: "tool.mjs", code: "/** Says what @type {string} is. */\nexport const a = 1;" },
];

const asCase = (entry: string | { filename: string; code: string }) =>
  typeof entry === "string" ? { code: entry } : entry;

RuleTester.describe = describe;
RuleTester.it = it;
new RuleTester().run("no-comments", noComments, {
  valid: [
    ...accepted.map(asCase),
    { code: "// one approved fact\nrun();", options: [{ approved: 1 }] },
  ],
  invalid: [
    ...rejected.map((entry) => ({ ...asCase(entry), errors: [{ messageId: "noComment" }] })),
    {
      code: "// one approved fact\n// one more\nrun();",
      options: [{ approved: 1 }],
      errors: [{ messageId: "noComment" }, { messageId: "noComment" }],
    },
    { code: "run();", options: [{ approved: 1 }], errors: [{ messageId: "staleApproval" }] },
  ],
});

const selfDisables = [
  "// oxlint-disable-next-line local/no-comments -- approved\n// a narrating comment\nrun();",
  "/* oxlint-disable */\n// a narrating comment\nrun();",
  "/* oxlint-disable -- everything */\n// a narrating comment\nrun();",
  "run(); // oxlint-disable-line -- everything",
  "/* oxlint-disable local/no-comments -- approved */\n// a narrating comment\nrun();",
  "run(); // oxlint-disable-line local/no-comments -- approved",
  "/* oxlint-disable no-comments -- approved */\n// a narrating comment\nrun();",
  "/* oxlint-disable --approved */\n// a narrating comment\nrun();",
  "/* oxlint-disable --approved -- twice */\n// a narrating comment\nrun();",
  "/* oxlint-disable all -- approved */\n// a narrating comment\nrun();",
  "/* oxlint-disable no-var local/no-comments -- approved */\n// a narrating comment\nrun();",
  "/* oxlint-disable local/no-comments-- approved */\n// a narrating comment\nrun();",
  "/* oxlint-disable local/no-comments--x -- approved */\n// a narrating comment\nrun();",
  "/* oxlint-disable local/no-comments --- approved */\n// a narrating comment\nrun();",
  "// oxlint-disable-next-line no-console\nconsole.log(1);",
];
const commentedPaths = [
  "apps/web/lib/a.ts",
  "apps/web/tests/a.test.ts",
  "packages/utils/src/a.ts",
  "supabase/functions/a/index.ts",
  "scripts/a.mjs",
];
const VENDORED = "apps/web/components/ui/a.tsx";
const UNUSED_DISABLE = "apps/web/lib/unused-disable.ts";
const pathOf = (code: string) => `scripts/sample-${selfDisables.indexOf(code)}.ts`;

const broken = lintPlanted([
  ...selfDisables.map((code) => ({ path: pathOf(code), code })),
  ...[...commentedPaths, VENDORED].map((path) => ({
    path,
    code: "// a narrating comment\nexport const a = 1;\n",
  })),
  {
    path: UNUSED_DISABLE,
    code: "// oxlint-disable-next-line no-var -- old browsers\nexport const a = 1;\n",
  },
]);

it.each(selfDisables)("cannot be disabled inline by %j", (code) => {
  expect(broken.get(pathOf(code))).toContain("local(no-comments)");
});

it.each(commentedPaths)("rejects a comment in %s", (path) => {
  expect(broken.get(path)).toEqual(["local(no-comments)"]);
});

it("leaves comments to vendored UI", () => {
  expect(broken.get(VENDORED)).toEqual([]);
});

it("rejects a disable directive that hides nothing", () => {
  expect(broken.get(UNUSED_DISABLE)).toEqual([
    expect.stringContaining("Unused oxlint-disable directive"),
  ]);
});
