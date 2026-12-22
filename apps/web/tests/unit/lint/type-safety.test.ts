// @vitest-environment node
import { join } from "node:path";
import { ESLint } from "eslint";
import { expect, it } from "vitest";

const REPO_ROOT = join(__dirname, "../../../../..");
const eslint = new ESLint({ cwd: REPO_ROOT });

const WEB = "apps/web/lib/routes.ts";
const PACKAGE = "packages/utils/src/initials.ts";
const EDGE_FUNCTION = "supabase/functions/_shared/is-record.ts";

async function brokenRules(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath: join(REPO_ROOT, filePath) });
  return result?.messages.map(({ ruleId, message }) => ruleId ?? message);
}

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
  ["a cast in the app", cast, WEB, "@typescript-eslint/no-unsafe-type-assertion"],
  ["a cast in a package", cast, PACKAGE, "@typescript-eslint/no-unsafe-type-assertion"],
  ["a cast in an Edge Function", cast, EDGE_FUNCTION, "no-restricted-syntax"],
  ["an angle bracket cast in an Edge Function", angleCast, EDGE_FUNCTION, "no-restricted-syntax"],
  ["a non-null assertion in the app", nonNull, WEB, "@typescript-eslint/no-non-null-assertion"],
  ["a non-null assertion in an Edge Function", nonNull, EDGE_FUNCTION, "no-restricted-syntax"],
  ["a missing case", missingCase, WEB, "@typescript-eslint/switch-exhaustiveness-check"],
])("rejects %s", { timeout: 60_000 }, async (_what, code, filePath, rule) => {
  expect(await brokenRules(code, filePath)).toEqual([rule]);
});

it.each([WEB, PACKAGE, EDGE_FUNCTION])("accepts as const in %s", async (filePath) => {
  expect(await brokenRules('export const THEMES = ["light"] as const;\n', filePath)).toEqual([]);
});
