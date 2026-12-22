// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

const REPO_ROOT = resolve(__dirname, "../../../../..");
const read = (file: string) => readFileSync(join(REPO_ROOT, file), "utf8");
const markdownIn = (folder: string) =>
  readdirSync(join(REPO_ROOT, folder), { encoding: "utf8", recursive: true })
    .filter((file) => file.endsWith(".md"))
    .map((file) => join(folder, file));

it("the light profile keeps every decision that CLAUDE.md, the rules and the standards cite", () => {
  const kept: string[] =
    read("scripts/fork-profiles/foundational-adrs.txt").match(/^\d{4}\b/gm) ?? [];
  const cited = ["CLAUDE.md", ...markdownIn(".claude/rules"), ...markdownIn("docs/standards")]
    .flatMap((file) => [...read(file).matchAll(/\badr[-/](\d{4})\b/gi)])
    .map(([, id]) => id ?? "");

  expect(cited).not.toHaveLength(0);
  expect([...new Set(cited)].filter((id) => !kept.includes(id)).sort()).toEqual([]);
});
