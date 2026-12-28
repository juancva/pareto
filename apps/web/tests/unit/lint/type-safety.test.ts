// @vitest-environment node
import { expect, it } from "vitest";

import { lintPlanted } from "./lint-planted";

const WEB = "apps/web/lib";
const PACKAGE = "packages/utils/src";
const EDGE_FUNCTION = "supabase/functions/_shared";
const TEST = "apps/web/tests/sample.test.ts";

const cast = "export const read = (reply: unknown) => reply as { id: string };\n";
const angleCast = "export const read = (reply: unknown) => <{ id: string }>reply;\n";
const nonNull = "export const read = (name: string | null) => name!.length;\n";
const missingCase = `export function label(theme: "light" | "dark") {
  switch (theme) {
    case "light":
      return "Light";
  }
}
`;

const NARROWING = "typescript(no-unsafe-type-assertion)";
const ANY_CAST = "typescript(consistent-type-assertions)";
const NON_NULL = "typescript(no-non-null-assertion)";
const rejected = [
  { what: "a cast in the app", code: cast, folder: WEB, rule: NARROWING },
  { what: "a cast in a package", code: cast, folder: PACKAGE, rule: NARROWING },
  { what: "a cast in an Edge Function", code: cast, folder: EDGE_FUNCTION, rule: ANY_CAST },
  {
    what: "an angle bracket cast in an Edge Function",
    code: angleCast,
    folder: EDGE_FUNCTION,
    rule: ANY_CAST,
  },
  { what: "a non-null assertion in the app", code: nonNull, folder: WEB, rule: NON_NULL },
  {
    what: "a non-null assertion in an Edge Function",
    code: nonNull,
    folder: EDGE_FUNCTION,
    rule: NON_NULL,
  },
  {
    what: "a missing case",
    code: missingCase,
    folder: WEB,
    rule: "typescript(switch-exhaustiveness-check)",
  },
].map((planted, index) => ({ ...planted, path: `${planted.folder}/rejected-${index}.ts` }));
const constPaths = [WEB, PACKAGE, EDGE_FUNCTION].map((folder) => `${folder}/themes.ts`);

const broken = lintPlanted([
  ...rejected,
  ...constPaths.map((path) => ({ path, code: 'export const THEMES = ["light"] as const;\n' })),
  { path: TEST, code: cast + nonNull.replace("read", "size") },
]);

it.each(rejected)("rejects $what", ({ path, rule }) => {
  expect(broken.get(path)).toEqual([rule]);
});

it.each(constPaths)("accepts as const in %s", (path) => {
  expect(broken.get(path)).toEqual([]);
});

it("lets tests cast and use a non-null assertion", () => {
  expect(broken.get(TEST)).toEqual([]);
});
