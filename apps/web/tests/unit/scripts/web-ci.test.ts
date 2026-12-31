// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, matchesGlob } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { fakeCommand, pathWith, writeFile } from "../../utils/script-sandbox";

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
  on: { pull_request: { types?: string[] }; push: { "paths-ignore": string[] } };
  jobs: Record<string, Job>;
};
const needsOf = (id: string) => [jobs[id]?.needs ?? []].flat();

const REQUIRED = ["ci", "integration", "e2e"];
const WORK = Object.keys(jobs).filter((id) => id !== "proof" && !REQUIRED.includes(id));

let sandbox: string;
beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "web-ci-"));
});
afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

function protectMain(...args: string[]) {
  const FAKE_GH = `echo "$*" >> "${sandbox}/calls"
case "$*" in
  "repo view"*) echo tester/app ;;
  *"--input -"*) cat > "${sandbox}/ruleset" ;;
esac`;
  fakeCommand(sandbox, "gh", FAKE_GH);
  const { status } = spawnSync("bash", [join(ROOT, "scripts/protect-main.sh"), ...args], {
    env: { ...process.env, PATH: pathWith(sandbox) },
  });
  const ruleset = () => JSON.parse(readFileSync(join(sandbox, "ruleset"), "utf8"));
  return { status, ruleset: status === 0 ? ruleset() : null };
}

describe("Web CI", () => {
  it("requires its three results on main, and gives them another name anywhere else", () => {
    const { ruleset } = protectMain();
    expect(ruleset).toMatchObject({
      enforcement: "active",
      conditions: { ref_name: { include: ["refs/heads/main"], exclude: [] } },
    });
    const { parameters } = ruleset.rules.find(
      ({ type }: { type: string }) => type === "required_status_checks",
    );
    const onlyForMain = "${{ github.base_ref != 'main' && ', not for main' || '' }}";
    expect(
      parameters.required_status_checks.map(
        ({ context }: { context: string }) => `${context}${onlyForMain}`,
      ),
    ).toEqual(REQUIRED.map((id) => jobs[id]?.name));
  });

  it("holds a merge to main while a review thread is open", () => {
    expect(protectMain().ruleset.rules).toContainEqual({
      type: "pull_request",
      parameters: expect.objectContaining({ required_review_thread_resolution: true }),
    });
  });

  it("audits the Edge Functions with the Deno version that tests them", () => {
    const { env } = parse(read(".github/workflows/web-ci.yml"));
    expect(read(".github/workflows/security.yml")).toContain(`deno-version: "${env.DENO}"`);
  });

  it("does not protect main when it is asked for another branch", () => {
    expect(protectMain("dev").status).toBe(2);
  });

  it("never skips a required result on main, because GitHub counts a skipped one as passed", () => {
    for (const id of REQUIRED) {
      expect(jobs[id]?.if).toBe("${{ always() && github.base_ref == 'main' }}");
    }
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
    const [script, ...others] = new Set(REQUIRED.map((id) => jobs[id]?.steps[0]?.run));
    expect(others).toEqual([]);
    const { status } = spawnSync("bash", ["-e", "-c", script ?? "false"], {
      env: { ...process.env, PROOF, JOBS },
    });
    expect(status === 0).toBe(passes);
  });

  it.each([
    ["unit", "Unit tests of the app", "--shard=${{ matrix.shard }}"],
    ["integration-shards", "Integration tests", "--shard=${{ matrix.shard }}"],
    ["e2e-shards", "E2E tests", '--shard="$SHARD"'],
  ])("gives the %s job every part of its suite", (id, step, argument) => {
    const parts = jobs[id]?.strategy?.matrix.shard.filter((shard) => shard.includes("/")) ?? [];
    expect(parts).toEqual(parts.map((_, at) => `${at + 1}/${parts.length}`));
    expect(parts).not.toEqual([]);
    if (id === "e2e-shards") {
      expect(jobs[id]?.strategy?.matrix.shard).toContain("with email confirmation");
    }
    expect(jobs[id]?.steps.find(({ name }) => name === step)?.run).toContain(argument);
  });

  it("runs a step on a condition only in the first runner, with email confirmation or on failure", () => {
    const conditions = Object.values(jobs)
      .flatMap((job) => job.steps)
      .flatMap((step) => step.if ?? []);
    expect(new Set(conditions)).toEqual(
      new Set([
        "strategy.job-index == 0",
        "matrix.shard == 'with email confirmation'",
        "failure()",
      ]),
    );
  });

  describe("a pull request to main", () => {
    const green = {
      conclusion: "success" as string | null,
      run_attempt: 1,
      tree: "same",
      hoursAgo: 1,
      branch: "dev",
      event: "push",
    };
    const answerAsGitHub = (answerFile: string) => `
      const url = new URL(process.argv[2], "https://api.github.com");
      const asked = (name) => url.searchParams.get(name);
      if (url.pathname.includes("/git/commits/")) {
        console.log("same");
      } else {
        const since = Date.parse((asked("created") ?? "").replace(/^>=/, "")) || 0;
        const runs = JSON.parse(require("node:fs").readFileSync("${answerFile}", "utf8"));
        const workflow_runs = runs.filter(
          (run) =>
            Date.parse(run.created_at) >= since &&
            ["event", "branch"].every((name) => [null, run[name]].includes(asked(name))) &&
            [null, run.conclusion].includes(asked("status")),
        );
        const page = workflow_runs.slice(0, Number(asked("per_page") ?? 30));
        console.log(JSON.stringify({ total_count: workflow_runs.length, workflow_runs: page }));
      }
    `;
    const findProof = (runs: (typeof green)[]) => {
      const answer = runs.map(({ tree, hoursAgo, ...run }, at) => ({
        ...run,
        created_at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
        head_commit: { tree_id: tree },
        html_url: `run-${at}`,
      }));
      const [output, github] = [join(sandbox, "output"), join(sandbox, "github.cjs")];
      writeFile(output, "");
      writeFile(join(sandbox, "answer"), JSON.stringify(answer));
      writeFile(github, answerAsGitHub(join(sandbox, "answer")));
      fakeCommand(sandbox, "gh", `shift; exec "${process.execPath}" "${github}" "$@"`);
      spawnSync("bash", ["-e", "-c", jobs.proof?.steps[0]?.run ?? ""], {
        env: {
          ...process.env,
          PATH: pathWith(sandbox),
          GITHUB_OUTPUT: output,
          GITHUB_STEP_SUMMARY: join(sandbox, "summary"),
        },
      });
      return readFileSync(output, "utf8").trim();
    };

    it("reuses the newest push to dev with the same files", () => {
      expect(findProof([{ ...green, tree: "other" }, green, green])).toBe("run=run-1");
      expect(findProof([{ ...green, hoursAgo: 71 }])).toBe("run=run-0");
    });

    it.each([
      ["no push has the same files", [{ ...green, tree: "other" }]],
      ["there is no push", []],
      ["one of them failed", [{ ...green, conclusion: "failure" }, green]],
      ["one of them is still running", [{ ...green, conclusion: null }, green]],
      ["it passed only on a second attempt", [{ ...green, run_attempt: 2 }]],
      ["it passed more than 72 hours ago", [{ ...green, hoursAgo: 73 }]],
      ["it passed on another branch", [{ ...green, branch: "feat/x" }]],
      [
        "an older one is out of the page of GitHub",
        [...Array<typeof green>(100).fill(green), { ...green, conclusion: "failure" }],
      ],
      ["it was started by hand", [{ ...green, event: "workflow_dispatch" }]],
    ])("runs everything when %s", (_case, runs) => {
      expect(findProof(runs)).toBe("run=");
    });
  });

  it("does not start again when only the text of a pull request changes", () => {
    expect(on.pull_request.types ?? []).not.toContain("edited");
  });

  it.each([
    ["apps/second/app/page.tsx", true],
    ["tsconfig.json", true],
    [".husky/pre-commit", true],
    ["a-config-nobody-has-written-yet.json", true],
    ["CLAUDE.md", true],
    ["docs/operations-sop/first-deploy-checklist.md", true],
    ["docs/standards/database.md", false],
    ["GLOSSARY.md", false],
  ])("on a push that changes only %s, runs: %s", (file, runs) => {
    expect(!on.push["paths-ignore"].some((glob) => matchesGlob(file, glob))).toBe(runs);
  });

  it("follows an import from a TypeScript file of the app into a package", () => {
    const config = ["--config", ".dependency-cruiser.mjs", "--output-type", "json"];
    const checked = "apps/web/components/providers/query-provider.tsx";
    const { modules } = JSON.parse(
      execFileSync(join(ROOT, "node_modules/.bin/depcruise"), [...config, checked], {
        cwd: ROOT,
        encoding: "utf8",
      }),
    ) as { modules: { source: string; dependencies: { resolved: string }[] }[] };
    const imports = modules.find(({ source }) => source === checked)?.dependencies;
    expect(imports?.map(({ resolved }) => resolved)).toContain("packages/hooks/index.ts");
  });
});
