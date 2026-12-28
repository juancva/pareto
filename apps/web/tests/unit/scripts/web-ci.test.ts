// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, matchesGlob } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

interface Job {
  name: string;
  if?: string;
  needs?: string | string[];
  strategy?: { matrix: { shard: string[] } };
  steps: { name: string; run?: string; if?: string; "continue-on-error"?: boolean }[];
  "continue-on-error"?: boolean;
}

const ROOT = join(__dirname, "../../../../..");
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");

const { on, jobs } = parse(read(".github/workflows/web-ci.yml")) as {
  on: { pull_request: Record<string, string[]>; push: { branches: string[]; paths: string[] } };
  jobs: Record<string, Job>;
};
const needsOf = (id: string) => [jobs[id]?.needs ?? []].flat();

const REQUIRED = ["ci", "integration", "e2e"];
const WORK = Object.keys(jobs).filter((id) => id !== "proof" && !REQUIRED.includes(id));
const PULL_REQUEST_TO_MAIN_OR_NO_PULL_REQUEST =
  "(github.event_name != 'pull_request' || github.base_ref == 'main')";

function protectMain(...args: string[]) {
  const sandbox = mkdtempSync(join(tmpdir(), "protect-main-"));
  const FAKE_GH = `#!/bin/bash
echo "$*" >> "${sandbox}/calls"
case "$*" in
  "repo view"*) echo tester/app ;;
  *"--input -"*) cat > "${sandbox}/ruleset" ;;
esac
`;
  writeFileSync(join(sandbox, "gh"), FAKE_GH, { mode: 0o755 });
  try {
    const { status } = spawnSync("bash", [join(ROOT, "scripts/protect-main.sh"), ...args], {
      env: { ...process.env, PATH: `${sandbox}:${process.env.PATH}` },
    });
    const sent = (file: string) => execFileSync("cat", [join(sandbox, file)], { encoding: "utf8" });
    return { status, ruleset: status === 0 ? JSON.parse(sent("ruleset")) : null };
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
}

describe("Web CI", () => {
  it("runs on every pull request to dev and main, also when its base changes", () => {
    expect(on.pull_request).toEqual({
      branches: ["dev", "main"],
      types: ["opened", "synchronize", "reopened", "edited"],
    });
  });

  it("requires its three results on main, and nothing else", () => {
    const { ruleset } = protectMain();
    expect(ruleset).toMatchObject({
      enforcement: "active",
      conditions: { ref_name: { include: ["refs/heads/main"], exclude: [] } },
    });
    const { parameters } = ruleset.rules.find(
      ({ type }: { type: string }) => type === "required_status_checks",
    );
    expect(
      parameters.required_status_checks.map(({ context }: { context: string }) => context),
    ).toEqual(REQUIRED.map((id) => jobs[id]?.name));
  });

  it("does not protect main when it is asked for another branch", () => {
    expect(protectMain("dev").status).toBe(2);
  });

  it("skips a job only for a pull request to dev or files that are already proven", () => {
    const unlessProven = "!cancelled() && !needs.proof.outputs.run";
    const { proof, ci, integration, e2e, "e2e-shards": shards, ...others } = jobs;
    expect(proof?.if).toBe("github.event_name == 'pull_request' && github.base_ref == 'main'");
    expect([ci?.if, integration?.if]).toEqual(["always()", "always()"]);
    expect(e2e?.if).toBe(`\${{ always() && ${PULL_REQUEST_TO_MAIN_OR_NO_PULL_REQUEST} }}`);
    expect(shards?.if).toBe(
      `\${{ ${unlessProven} && ${PULL_REQUEST_TO_MAIN_OR_NO_PULL_REQUEST} }}`,
    );
    for (const job of Object.values(others)) expect(job.if).toBe(`\${{ ${unlessProven} }}`);
  });

  it("counts every job in a required result, and forgives none", () => {
    expect(REQUIRED.flatMap(needsOf).filter((id) => id !== "proof")).toEqual(WORK);
    for (const id of [...REQUIRED, ...WORK]) expect(needsOf(id)).toContain("proof");
    const forgiving = Object.values(jobs).flatMap((job) => [job, ...job.steps]);
    expect(forgiving.filter((entry) => entry["continue-on-error"] !== undefined)).toEqual([]);
  });

  it.each([
    ["every job passed", "", ["success", "success"], true],
    ["a job failed", "", ["success", "failure"], false],
    ["a job was cancelled", "", ["success", "cancelled"], false],
    ["a job was skipped without a proof", "", ["success", "skipped"], false],
    ["the same files are green on dev", "https://run", ["skipped", "skipped"], true],
    ["a job ran and failed next to a proof", "https://run", ["skipped", "failure"], false],
    ["there is no job", "", [], false],
  ])("gives the right result when %s", (_case, PROOF, results, passes) => {
    const JOBS = JSON.stringify({
      proof: { result: "failure" },
      ...Object.fromEntries(results.map((result, at) => [`job-${at}`, { result }])),
    });
    for (const id of REQUIRED) {
      const [step] = jobs[id]?.steps ?? [];
      const { status } = spawnSync("bash", ["-e", "-c", step?.run ?? "false"], {
        env: { ...process.env, PROOF, JOBS },
      });
      expect(status === 0).toBe(passes);
    }
  });

  it.each([
    ["unit", "Unit tests of the app", "--shard=${{ matrix.shard }}"],
    ["integration-shards", "Integration tests", "--shard=${{ matrix.shard }}"],
    ["e2e-shards", "E2E tests", '--shard="$SHARD"'],
  ])("gives the %s job every part of its suite", (id, step, argument) => {
    const parts = jobs[id]?.strategy?.matrix.shard.filter((shard) => shard.includes("/")) ?? [];
    expect(parts).toEqual(parts.map((_, at) => `${at + 1}/${parts.length}`));
    expect(parts).not.toEqual([]);
    expect(jobs[id]?.steps.find(({ name }) => name === step)?.run).toContain(argument);
  });

  describe("on push", () => {
    it.each([
      "apps/web/app/page.tsx",
      "apps/second/app/page.tsx",
      "packages/hooks/src/index.ts",
      "packages/new-package/src/index.ts",
      ".claude/hooks/ask-owner-for-exceptions.mjs",
      ".claude/settings.json",
      ".github/workflows/security.yml",
      "scripts/oxlint/live-reads.mjs",
      "oxlint.config.mts",
    ])("runs for a change in %s", (file) => {
      expect(on.push.paths.filter((glob) => matchesGlob(file, glob))).not.toEqual([]);
    });
  });

  it.each([
    ["Lint", "pnpm lint"],
    ["Import cycles and package boundaries", "pnpm depcruise:check"],
    ["Unused files, exports and dependencies", "pnpm knip"],
    ["Typecheck", "pnpm turbo typecheck"],
    ["Unit tests of the app", "pnpm turbo test --filter=@repo/web -- --shard=${{ matrix.shard }}"],
    ["Unit tests of the packages", "pnpm turbo test --filter=!@repo/web"],
    ["Build", "pnpm turbo build"],
  ])("runs %s on every app and package", (step, command) => {
    const steps = Object.values(jobs).flatMap((job) => job.steps);
    expect(steps.filter(({ name }) => name === step)).toEqual([
      expect.objectContaining({ run: command }),
    ]);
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
