// @vitest-environment node
import { join } from "node:path";
import { ESLint } from "eslint";
import { beforeAll, expect, it } from "vitest";

const REPO_ROOT = join(__dirname, "../../../../..");
const RULE = "no-restricted-syntax";
const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfig: {
    linterOptions: { reportUnusedDisableDirectives: "off" },
    languageOptions: { parserOptions: { projectService: false } },
    rules: {
      "@typescript-eslint/no-unsafe-type-assertion": "off",
      "@typescript-eslint/switch-exhaustiveness-check": "off",
    },
  },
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

beforeAll(async () => {
  await colorErrors(withClass("text-foreground"));
}, 60_000);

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
  "bg-[red]",
  "hover:border-t-[color:white]",
  "bg-[color(display-p3_1_0_0)]",
  "[fill:#fff]",
  "[color:red]",
])("rejects the class %s", async (className) => {
  expect(await colorErrors(withClass(className))).toHaveLength(1);
});

it.each([
  'export const Sample = () => <path fill="#1f2937" />;',
  'export const Sample = () => <p style={{ color: "rgb(0 0 0)" }} />;',
  'export const chart = { stroke: "oklch(0.5 0.2 30)" };',
  'export const Sample = () => <path fill="white" />;',
  'export const Sample = () => <path stroke={"black"} />;',
  'export const Sample = () => <p style={{ color: "red" }} />;',
  'export const Sample = () => <p style={{ backgroundColor: "white" }} />;',
  'export const Sample = () => <p style={{ color: "color(srgb 1 0 0)" }} />;',
  'export const Sample = () => <p style={{ border: "1px solid #000" }} />;',
  'export const Sample = () => <p style={{ background: "linear-gradient(to right, #fff, var(--card))" }} />;',
  'export const Sample = () => <p style={{ boxShadow: "0 0 0 #000" }} />;',
  'export const Sample = () => <p style={{ background: "linear-gradient(var(--card), #fff)" }} />;',
  'export const Sample = () => <p style={{ border: "1px solid red" }} />;',
  'export const Sample = ({ bad }: { bad: boolean }) => <p style={{ borderColor: bad ? "red" : undefined }} />;',
  'export const Sample = ({ bad }: { bad: boolean }) => <path fill={bad ? "red" : "none"} />;',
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

it.each([
  'export const Sample = () => <a href="#main-content">Skip</a>;',
  'export const Sample = () => <a href="#feed">Feed</a>;',
  'export const Sample = () => <a href={"#feed"}>Feed</a>;',
  'export const link = { href: "#feed", label: "Feed" };',
  'export const title = "Order #1234";',
  'export const notice = "Orders #1234, #5678 (#9012) were refunded";',
  'export const notice = "#1234 was refunded";',
  'export const Sample = () => <path fill="none" stroke="currentColor" />;',
  'export const Sample = () => <p style={{ color: "var(--primary)" }} />;',
  'export const answer = "red";',
])("accepts %s", async (code) => {
  expect(await colorErrors(code)).toEqual([]);
});

it("checks the packages too", async () => {
  const code = 'export const badge = "bg-red-500";';
  expect(await colorErrors(code, "packages/utils/src/sample.ts")).toHaveLength(1);
});

it.each([
  "apps/web/components/ui/sample.tsx",
  "apps/web/tests/unit/sample.test.ts",
  "packages/utils/__tests__/sample.test.ts",
])("leaves literal colors to %s", async (filePath) => {
  expect(await colorErrors('export const color = "#1f2937";', filePath)).toEqual([]);
});
