// @vitest-environment node
import { expect, it } from "vitest";

import { brokenRules } from "./lint-planted";

const WEB = "apps/web/lib/routes.ts";
const PACKAGE = "packages/utils/src/initials.ts";
const EDGE_FUNCTION = "supabase/functions/_shared/is-record.ts";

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

it.each([
  ["a cast in the app", cast, WEB, "typescript(no-unsafe-type-assertion)"],
  ["a cast in a package", cast, PACKAGE, "typescript(no-unsafe-type-assertion)"],
  ["a cast in an Edge Function", cast, EDGE_FUNCTION, "eslint-js(no-restricted-syntax)"],
  [
    "an angle bracket cast in an Edge Function",
    angleCast,
    EDGE_FUNCTION,
    "eslint-js(no-restricted-syntax)",
  ],
  ["a non-null assertion in the app", nonNull, WEB, "typescript(no-non-null-assertion)"],
  [
    "a non-null assertion in an Edge Function",
    nonNull,
    EDGE_FUNCTION,
    "eslint-js(no-restricted-syntax)",
  ],
  ["a missing case", missingCase, WEB, "typescript(switch-exhaustiveness-check)"],
])("rejects %s", (_what, code, filePath, rule) => {
  expect(brokenRules(code, filePath)).toEqual([rule]);
});

it.each([WEB, PACKAGE, EDGE_FUNCTION])("accepts as const in %s", (filePath) => {
  expect(brokenRules('export const THEMES = ["light"] as const;\n', filePath)).toEqual([]);
});

it("lets tests cast and use a non-null assertion", () => {
  expect(
    brokenRules(cast + nonNull.replace("read", "size"), "apps/web/tests/sample.test.ts"),
  ).toEqual([]);
});
