// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const GLOBALS_CSS = readFileSync(join(__dirname, "../../../app/globals.css"), "utf8");
const TOKENS_WITHOUT_COLOR = ["--radius"];

function colorTokens(selector: ":root" | ".dark"): string[] {
  const block = GLOBALS_CSS.split(`\n${selector} {\n`)[1]?.split("\n}")[0];
  if (!block) throw new Error(`globals.css has no ${selector} block`);
  const names = [...block.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1] ?? "");
  return names.filter((name) => !TOKENS_WITHOUT_COLOR.includes(name)).sort();
}

it("defines the same color tokens in light and dark", () => {
  expect(colorTokens(":root")).toContain("--background");
  expect(colorTokens(".dark")).toEqual(colorTokens(":root"));
});
