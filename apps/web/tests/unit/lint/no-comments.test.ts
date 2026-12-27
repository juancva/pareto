// @vitest-environment node
import { Linter, RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import { noComments } from "../../../../../scripts/eslint/no-comments.mjs";

const accepted = [
  "const url = 'https://example.com';",
  "#!/usr/bin/env node\nrun();",
  "// eslint-disable-next-line no-console -- the CLI prints its result\nconsole.log(1);",
  "/* eslint-disable no-console, no-alert -- the CLI prints its result */\nconsole.log(1);",
  "// @ts-expect-error the fixture is partial\nrun();",
  "// @vitest-environment node",
  "// prettier-ignore\nrun();",
  "// deno-lint-ignore no-explicit-any\nrun();",
  "// realtime: skipped: the page is static: authorized by Ana on 2026-01-31\nrun();",
  {
    filename: "tool.mjs",
    code: "/** @type {import('eslint').Linter.Config} */\nexport default {};",
  },
];

const rejected = [
  "// Increment the counter\nrun();",
  "// WHY: the vendor retries\nrun();",
  "/* WHY: the vendor retries */\nrun();",
  "/** Runs the job. */\nrun();",
  "// global state lives here\nrun();",
  "// exported for tests\nrun();",
  "// eslint does not like this\nrun();",
  "// eslint-disable-next-line no-console\nconsole.log(1);",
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
new RuleTester({ linterOptions: { reportUnusedDisableDirectives: "off" } }).run(
  "no-comments",
  noComments,
  {
    valid: accepted.map(asCase),
    invalid: rejected.map((entry) => ({ ...asCase(entry), errors: [{ messageId: "noComment" }] })),
  },
);

describe("no-comments cannot be disabled inline", () => {
  it.each([
    "// eslint-disable-next-line local/no-comments -- approved\n// a narrating comment\nrun();",
    "/* eslint-disable */\n// a narrating comment\nrun();",
    "/* eslint-disable -- everything */\n// a narrating comment\nrun();",
    "run(); // eslint-disable-line -- everything",
    "/* eslint-disable local/no-comments -- approved */\n// a narrating comment\nrun();",
    "run(); // eslint-disable-line local/no-comments -- approved",
  ])("reports %j", (code) => {
    const messages = new Linter().verify(code, {
      plugins: { local: { rules: { "no-comments": noComments } } },
      rules: { "local/no-comments": "error" },
    });

    expect(messages.map(({ messageId }) => messageId)).toContain("noSelfDisable");
  });
});
