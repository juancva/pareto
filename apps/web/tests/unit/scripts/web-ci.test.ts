// @vitest-environment node
import { readFileSync } from "node:fs";
import { join, matchesGlob } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../../../../..");
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");

const workflow = read(".github/workflows/web-ci.yml");
const [, checks = ""] = /\n {2}ci:\n([\s\S]*?)\n {2}integration:\n/.exec(workflow) ?? [];

function pathsOf(): string[] {
  const block = /\n {2}push:\n[\s\S]*?paths:\n((?: {6}- .*\n)+)/.exec(workflow);
  return [...(block?.[1] ?? "").matchAll(/- "(.+)"/g)].map(([, glob = ""]) => glob);
}

const commandOf = (step: string) =>
  new RegExp(`- name: ${step}\\n(?: {8}.*\\n)*? {8}run: (.*)`).exec(checks)?.[1];

describe("Web CI", () => {
  it("runs on every pull request to dev and main, so a required check never stays pending", () => {
    expect(workflow).toContain("  pull_request:\n    branches: [dev, main]\n  push:\n");
  });

  it("runs the browser tests on a pull request to main", () => {
    expect(workflow).toContain(
      "if: github.event_name != 'pull_request' || github.base_ref == 'main'",
    );
  });

  it("names its jobs as the checks that main requires", () => {
    const required = [...read("scripts/protect-main.sh").matchAll(/"context": "(.+?)"/g)];
    const jobs = [...workflow.matchAll(/^ {4}name: (.+)$/gm)];
    expect(required.map(([, name]) => name)).toEqual(jobs.map(([, name]) => name));
  });

  describe("on push", () => {
    it.each([
      "apps/web/app/page.tsx",
      "apps/second/app/page.tsx",
      "packages/hooks/src/index.ts",
      "packages/new-package/src/index.ts",
      ".claude/hooks/ask-owner-for-exceptions.mjs",
      ".claude/settings.json",
      "scripts/oxlint/live-reads.mjs",
      "oxlint.config.mts",
    ])("runs for a change in %s", (file) => {
      expect(pathsOf().filter((glob) => matchesGlob(file, glob))).not.toEqual([]);
    });
  });

  it.each([
    ["Lint", "pnpm lint"],
    ["Import cycles and package boundaries", "pnpm depcruise:check"],
    ["Unused files, exports and dependencies", "pnpm knip"],
    ["Typecheck", "pnpm turbo typecheck"],
    ["Unit tests", "pnpm turbo test"],
    ["Build", "pnpm turbo build"],
  ])("runs %s on every app and package", (step, command) => {
    expect(commandOf(step)).toBe(command);
  });

  it("checks the import boundaries of every app", () => {
    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    expect(scripts["depcruise:check"]).toMatch(/ apps packages$/);
  });

  it("tests the protection hook again when it changes", () => {
    const { tasks } = JSON.parse(read("turbo.json")) as {
      tasks: Record<string, { inputs?: string[] }>;
    };
    expect(tasks["@repo/web#test"]?.inputs).toContain("$TURBO_ROOT$/.claude/hooks/**");
  });
});
