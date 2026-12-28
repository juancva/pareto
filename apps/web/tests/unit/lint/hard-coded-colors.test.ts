// @vitest-environment node
import { expect, it } from "vitest";

import { lintPlanted } from "./lint-planted";

const RULE = "eslint-js(no-restricted-syntax)";

const withClass = (className: string) =>
  `export const Sample = () => <p className="${className}" />;`;

const rejectedClasses = [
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
];

const rejectedCode = [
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
];

const acceptedClasses = [
  "bg-background text-foreground/80 border-border",
  "bg-success text-destructive-foreground ring-ring/50",
  "bg-transparent text-current fill-current",
  "grid-cols-[1fr_auto] text-[length:var(--size)] bg-(--sidebar)",
  "whitespace-nowrap border-2 text-sm",
];

const acceptedCode = [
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
];

const LITERAL_COLOR = 'export const color = "#1f2937";';
const PACKAGE = "packages/utils/src/sample.ts";
const exemptPaths = [
  "apps/web/components/ui/sample.tsx",
  "apps/web/tests/unit/sample.test.ts",
  "packages/utils/__tests__/sample.test.ts",
];

const snippets = [
  ...[...rejectedClasses, ...acceptedClasses].map(withClass),
  ...rejectedCode,
  ...acceptedCode,
];
const pathOf = (code: string) => `apps/web/components/sample-${snippets.indexOf(code)}.tsx`;
const broken = lintPlanted([
  ...snippets.map((code) => ({ path: pathOf(code), code })),
  { path: PACKAGE, code: LITERAL_COLOR },
  ...exemptPaths.map((path) => ({ path, code: LITERAL_COLOR })),
]);

it.each(rejectedClasses)("rejects the class %s", (className) => {
  expect(broken.get(pathOf(withClass(className)))).toEqual([RULE]);
});

it.each(rejectedCode)("rejects the color in %s", (code) => {
  expect(broken.get(pathOf(code))).toEqual([RULE]);
});

it.each(acceptedClasses)("accepts the class %s", (className) => {
  expect(broken.get(pathOf(withClass(className)))).toEqual([]);
});

it.each(acceptedCode)("accepts %s", (code) => {
  expect(broken.get(pathOf(code))).toEqual([]);
});

it("checks the packages too", () => {
  expect(broken.get(PACKAGE)).toEqual([RULE]);
});

it.each(exemptPaths)("leaves literal colors to %s", (path) => {
  expect(broken.get(path)).toEqual([]);
});
