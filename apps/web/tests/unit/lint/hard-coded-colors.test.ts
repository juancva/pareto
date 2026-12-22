// @vitest-environment node
import { join } from "node:path";
import { ESLint } from "eslint";
import { expect, it } from "vitest";

const REPO_ROOT = join(__dirname, "../../../../..");
const RULE = "no-restricted-syntax";
const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfig: { linterOptions: { reportUnusedDisableDirectives: "off" } },
});

async function colorErrors(code: string, filePath = "apps/web/components/sample.tsx") {
  const [result] = await eslint.lintText(code, { filePath: join(REPO_ROOT, filePath) });
  if (!result) throw new Error(`ESLint ignores ${filePath}`);
  const parseError = result.messages.find(({ fatal }) => fatal);
  if (parseError) throw new Error(parseError.message);
  return result.messages.filter(({ ruleId }) => ruleId === RULE);
}

function withClass(className: string): string {
  return `export const Sample = () => <p className="${className}" />;`;
}

it.each([
  "text-red-500",
  "p-4 dark:hover:bg-slate-900/50",
  "border-t-zinc-200",
  "ring-offset-gray-100",
  "bg-white",
  "text-black",
  "bg-[#fff]",
  "from-[oklch(0.5_0.2_30)]",
  "shadow-[0_0_4px_rgba(0,0,0,0.5)]",
  "bg-(--color-blue-500)",
])("rejects the class %s", async (className) => {
  expect(await colorErrors(withClass(className))).toHaveLength(1);
});

it.each([
  'export const Sample = () => <path fill="#1f2937" />;',
  'export const Sample = () => <p style={{ color: "rgb(0 0 0)" }} />;',
  'export const chart = { stroke: "oklch(0.5 0.2 30)" };',
  "export const sample = (size: string) => `bg-red-500 ${size}`;",
  "export const sample = (size: string) => `${size} #FFFFFF`;",
])("rejects the color in %s", async (code) => {
  expect(await colorErrors(code)).toHaveLength(1);
});

it.each([
  "bg-background text-foreground/80 border-border",
  "bg-success text-destructive-foreground ring-ring/50",
  "bg-transparent text-current fill-current",
  "grid-cols-[1fr_auto] text-[length:var(--size)] bg-(--sidebar)",
  "whitespace-nowrap border-2 text-sm",
])("accepts %s", async (className) => {
  expect(await colorErrors(withClass(className))).toEqual([]);
});

it("accepts a link to a section of the page", async () => {
  const link = 'export const Sample = () => <a href="#main-content">Skip</a>;';
  expect(await colorErrors(link)).toEqual([]);
});

it("checks the packages too", async () => {
  const code = 'export const badge = "bg-red-500";';
  expect(await colorErrors(code, "packages/utils/src/sample.ts")).toHaveLength(1);
});

it.each([
  "apps/web/components/ui/sample.tsx",
  "apps/web/lib/email/styles.ts",
  "apps/web/tests/unit/sample.test.ts",
  "packages/utils/__tests__/sample.test.ts",
])("leaves literal colors to %s", async (filePath) => {
  expect(await colorErrors('export const color = "#1f2937";', filePath)).toEqual([]);
});
