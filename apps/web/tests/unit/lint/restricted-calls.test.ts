// @vitest-environment node
import { join } from "node:path";
import { ESLint } from "eslint";
import { expect, it } from "vitest";

const REPO_ROOT = join(__dirname, "../../../../..");
const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfig: {
    languageOptions: { parserOptions: { projectService: false } },
    rules: {
      "@typescript-eslint/no-unsafe-type-assertion": "off",
      "@typescript-eslint/switch-exhaustiveness-check": "off",
    },
  },
});

const OPENER = "packages/hooks/src/subscribe-to-broadcast.ts";
const opensChannel = `export const open = (supabase: { channel: (name: string) => void }) =>
  supabase.channel("orders");
`;

async function brokenRules(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath: join(REPO_ROOT, filePath) });
  return result?.messages.map(({ ruleId, message }) => ruleId ?? message);
}

it.each([
  "apps/web/components/orders.tsx",
  "packages/hooks/src/use-orders.ts",
  "supabase/functions/orders/index.ts",
])("rejects a channel opened in %s", { timeout: 60_000 }, async (filePath) => {
  expect(await brokenRules(opensChannel, filePath)).toEqual(["no-restricted-syntax"]);
});

it("lets subscribeToBroadcast open a channel, and still checks its colors", async () => {
  expect(await brokenRules(opensChannel, OPENER)).toEqual([]);
  expect(await brokenRules('export const color = "bg-red-500";\n', OPENER)).toEqual([
    "no-restricted-syntax",
  ]);
});

it.each(["apps/web/components/orders.tsx", OPENER])(
  "rejects a date printed in the zone of the machine in %s",
  async (filePath) => {
    const code = "export const show = (date: Date) => date.toLocaleDateString();\n";
    expect(await brokenRules(code, filePath)).toEqual(["no-restricted-syntax"]);
  },
);
