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

async function problems(expression: string, filePath: string) {
  const code = `export const show = (date: Date) => ${expression};\n`;
  const [result] = await eslint.lintText(code, { filePath: join(REPO_ROOT, filePath) });
  return result?.messages.map(({ ruleId, message }) => `${ruleId}: ${message}`);
}

it.each([
  ["date.toLocaleDateString()", "apps/web/components/orders.tsx"],
  ['date?.toLocaleTimeString("en-US")', "packages/hooks/src/use-orders.ts"],
  ["date.toLocaleDateString()", "packages/hooks/src/subscribe-to-broadcast.ts"],
])("rejects %s in %s", { timeout: 60_000 }, async (expression, filePath) => {
  expect(await problems(expression, filePath)).toEqual([
    expect.stringMatching(/^no-restricted-syntax: .*formatDate\*/),
  ]);
});

it("accepts a number written for the reader", { timeout: 60_000 }, async () => {
  expect(await problems("date.getTime().toLocaleString()", "apps/web/components/a.tsx")).toEqual(
    [],
  );
});
