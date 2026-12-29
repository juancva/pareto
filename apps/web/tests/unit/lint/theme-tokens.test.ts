// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const GLOBALS_CSS = readFileSync(join(__dirname, "../../../app/globals.css"), "utf8");
const TOKENS_WITHOUT_COLOR = ["--radius"];

type Theme = ":root" | ".dark";

function tokensOf(selector: Theme): Map<string, string> {
  const block = GLOBALS_CSS.split(`\n${selector} {\n`)[1]?.split("\n}")[0];
  if (!block) throw new Error(`globals.css has no ${selector} block`);
  return new Map(
    [...block.matchAll(/^\s*(--[\w-]+): (.+);$/gm)].map(([, name = "", value = ""]) => [
      name,
      value,
    ]),
  );
}

function colorTokens(selector: Theme): string[] {
  const names = [...tokensOf(selector).keys()];
  return names.filter((name) => !TOKENS_WITHOUT_COLOR.includes(name)).sort();
}

function luminanceOf(oklch: string): number {
  const [lightness = NaN, chroma = NaN, hue = NaN] = (/^oklch\(([\d. ]+)\)$/.exec(oklch)?.[1] ?? "")
    .split(" ")
    .map(Number);
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const inGamut = (channel: number) => Math.min(1, Math.max(0, channel));
  return (
    0.2126 * inGamut(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    0.7152 * inGamut(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    0.0722 * inGamut(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}

function contrast(selector: Theme, text: string, surface: string): number {
  const luminances = [text, surface].map((name) =>
    luminanceOf(tokensOf(selector).get(`--${name}`) ?? ""),
  );
  return (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05);
}

it("defines the same color tokens in light and dark", () => {
  expect(colorTokens(":root")).toContain("--background");
  expect(colorTokens(".dark")).toEqual(colorTokens(":root"));
});

it.each([
  ["foreground", "background"],
  ["foreground", "muted"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "popover"],
  ["primary-foreground", "primary"],
  ["primary-text", "background"],
  ["primary-text", "card"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["destructive", "background"],
  ["destructive", "card"],
  ["destructive", "popover"],
  ["success-foreground", "success"],
  ["success", "background"],
  ["success", "card"],
  ["warning-foreground", "warning"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-accent-foreground", "sidebar-accent"],
])("the text %s can be read on %s in both themes", (text, surface) => {
  expect(contrast(":root", text, surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(".dark", text, surface)).toBeGreaterThanOrEqual(4.5);
});

it("gives the utility text-primary the color made for text", () => {
  expect(GLOBALS_CSS).toContain("--text-color-primary: var(--primary-text);");
});
