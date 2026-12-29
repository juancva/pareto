// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configWith,
  envExampleWith,
  type Ports,
  readCheckout,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";

vi.setConfig({ testTimeout: 30_000 });

const FILES_WITH_PORTS = [
  "supabase/config.toml",
  "supabase/functions/.env.example",
  "apps/web/.env.example",
  ".github/workflows/web-ci.yml",
];
const ONLY_IN_THE_TEMPLATE = [
  ".claude/skills/start-here/SKILL.md",
  ".gitattributes",
  "apps/web/tests/unit/scripts/create-project.test.ts",
  "scripts/create-project.sh",
];
const MOVED_TEMPLATE = { api: 55321, inspector: 8083, app: 4000 };

const gitEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.test",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.test",
};

describe("the ports of a new project", () => {
  let sandbox: string;

  beforeEach(() => {
    extraFiles = {};
    sandbox = mkdtempSync(join(tmpdir(), "create-project-ports-"));
    mkdirSync(join(sandbox, "bin"));
    for (const command of ["docker", "supabase", "pnpm", "rsync"]) {
      writeFileSync(join(sandbox, "bin", command), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    }
  });
  afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

  const at = (offset: number): Ports => ({
    api: TEMPLATE_PORTS.api + offset,
    inspector: TEMPLATE_PORTS.inspector + offset,
    app: TEMPLATE_PORTS.app + offset / 10,
  });
  const configOf = (name: string) => join(sandbox, "home/code", name, "supabase/config.toml");
  const addProject = (name: string, ports: Ports, extra = "") => {
    mkdirSync(dirname(configOf(name)), { recursive: true });
    writeFileSync(
      configOf(name),
      configWith(readCheckout("supabase/config.toml"), ports, name) + extra,
    );
  };
  const portsWithWorktrees = (name: string) => {
    const script = `source scripts/local-ports.sh
for slot in 0 1 2 3 4 5 6 7 8 9; do
  cp "${configOf(name)}" "${sandbox}/slot.toml"
  shift_config_ports "${sandbox}/slot.toml" $slot
  config_all_ports "${sandbox}/slot.toml"
  config_app_port "${sandbox}/slot.toml"
done`;
    const ports = execFileSync("bash", ["-c", script], { cwd: REPO_ROOT, encoding: "utf8" });
    return ports.trim().split("\n");
  };
  const template = () => join(sandbox, "template");
  let extraFiles: Record<string, string> = {};
  const createProject = (name: string, ...flags: string[]) => {
    if (!existsSync(template())) {
      const write = (file: string, content: string) => {
        mkdirSync(dirname(join(template(), file)), { recursive: true });
        writeFileSync(join(template(), file), content);
      };
      write("package.json", "{}\n");
      write("CLAUDE.md", readCheckout("CLAUDE.md"));
      write(
        "supabase/config.toml",
        configWith(readCheckout("supabase/config.toml"), TEMPLATE_PORTS),
      );
      for (const file of [
        "supabase/functions/.env.example",
        "apps/web/.env.example",
        "scripts/create-project.sh",
        "scripts/local-ports.sh",
      ]) {
        write(file, readCheckout(file));
      }
      const git = (...args: string[]) =>
        execFileSync("git", args, { cwd: template(), env: gitEnv });
      for (const [file, content] of Object.entries(extraFiles)) write(file, content);
      git("init", "-q", "-b", "main");
      git("add", "--force", ".");
      git("commit", "-q", "-m", "template");
    }
    const script = join(template(), "scripts/create-project.sh");
    execFileSync("bash", [script, name, "--no-github", ...flags], {
      env: {
        ...gitEnv,
        HOME: join(sandbox, "home"),
        PATH: `${join(sandbox, "bin")}:${process.env.PATH}`,
      },
      stdio: "pipe",
    });
  };

  it.each([
    ["the first project", [], 100],
    ["a project in the block before", [at(100)], 200],
    ["an old project, whose worktrees end inside the next block", [at(90)], 200],
    ["old projects ten ports apart", [at(10), at(20), at(130)], 300],
    ["a project that moved its app port up", [{ ...at(100), app: 3025 }], 400],
    ["a project that moved its inspector port up", [{ ...at(100), inspector: 8350 }], 400],
  ])("are free in every worktree slot: %s", (_name, existing: Ports[], offset) => {
    existing.forEach((ports, index) => addProject(`existing-${index}`, ports));
    createProject("new-app");
    const own = portsWithWorktrees("new-app");
    expect(own).toContain(String(TEMPLATE_PORTS.api + offset));
    for (const index of existing.keys()) {
      const taken = new Set(portsWithWorktrees(`existing-${index}`));
      expect(own.filter((port) => taken.has(port))).toEqual([]);
    }
  });

  it("leave out any other port that an existing project uses", () => {
    addProject("existing", at(100), `\n[new_service]\nport = ${TEMPLATE_PORTS.api + 250}\n`);
    createProject("new-app");
    expect(portsWithWorktrees("new-app")).toContain(String(TEMPLATE_PORTS.api + 400));
  });

  it("stop with a clear message when the block would pass the last port", () => {
    addProject("existing", { ...at(0), api: 65400 });
    expect(() => createProject("new-app")).toThrow(/would pass port 65535.*65400/);
  });

  it("are not given to a name that Supabase would cut, and nothing is written", () => {
    expect(() => createProject("a".repeat(39))).toThrow(/project name .*39 characters.*38/);
    expect(existsSync(join(sandbox, "home"))).toBe(false);
    createProject("a".repeat(38));
    expect(existsSync(configOf("a".repeat(38)))).toBe(true);
  });

  it.each(["my app", "_shop", "../shop"])(
    "are not given to %s, a name that Supabase would rename",
    (name) => {
      expect(() => createProject(name)).toThrow(/letters, digits/);
      expect(existsSync(join(sandbox, "home"))).toBe(false);
    },
  );

  it.each(["shop-1", "shop-9"])(
    "are not given to %s, the database name of a worktree of shop",
    (name) => {
      expect(() => createProject(name)).toThrow(/ends in -1 to -9.*worktree/);
      expect(existsSync(join(sandbox, "home"))).toBe(false);
      createProject("shop-10");
    },
  );

  it.each([
    ["shop", "shop"],
    ["shop", "shop-1"],
    ["pareto", "another"],
  ])("are not given to %s when a project in another folder is %s", (name, existing) => {
    addProject("renamed-folder", at(100));
    writeFileSync(
      configOf("renamed-folder"),
      configWith(readCheckout("supabase/config.toml"), at(100), existing),
    );
    expect(() => createProject(name)).toThrow(/share.*database/);
    expect(existsSync(join(sandbox, "home/code", name))).toBe(false);
  });

  it("are given from a branch other than main only when asked", () => {
    createProject("from-main");
    execFileSync("git", ["checkout", "-q", "-b", "feat/x"], { cwd: template() });
    expect(() => createProject("new-app")).toThrow(/on feat\/x, not on main.*--any-branch/);
    expect(existsSync(configOf("new-app"))).toBe(false);
    createProject("new-app", "--any-branch");
    expect(existsSync(configOf("new-app"))).toBe(true);
  });

  it("reach the first commit with every file, whatever the developer excludes from git", () => {
    const home = join(sandbox, "home");
    mkdirSync(join(home, "git-template/info"), { recursive: true });
    writeFileSync(join(home, "git-template/info/exclude"), "deno.lock\n");
    writeFileSync(join(home, "excludes"), "CLAUDE.md\n*.sql\n");
    writeFileSync(
      join(home, ".gitconfig"),
      `[core]\nexcludesFile = ${home}/excludes\n[init]\ntemplateDir = ${home}/git-template\n`,
    );
    const excluded = { "supabase/migrations/1_a.sql": "select 1;\n", "deno.lock": "{}\n" };
    extraFiles = { ...excluded, ".gitignore": ".env\n" };
    createProject("new-app");
    const committed = execFileSync("git", ["ls-tree", "-r", "--name-only", "HEAD"], {
      cwd: join(home, "code/new-app"),
      encoding: "utf8",
    });
    expect(committed.split("\n")).toEqual(
      expect.arrayContaining(["CLAUDE.md", ".gitignore", ...Object.keys(excluded)]),
    );
  });

  it("stop when the .gitignore of the template would leave out one of its own files", () => {
    extraFiles = { ".gitignore": "kept.txt\n", "docs/kept.txt": "kept\n" };
    expect(() => createProject("new-app")).toThrow(/not in the first commit[^]*docs\/kept\.txt/);
  });

  it("are free in every worktree slot of two projects created in a row", () => {
    createProject("first-app");
    createProject("second-app");
    const first = new Set(portsWithWorktrees("first-app"));
    expect(portsWithWorktrees("second-app").filter((port) => first.has(port))).toEqual([]);
  });
});

describe("the issue with what to do before the first deploy", () => {
  const CHECKLIST = "docs/operations-sop/first-deploy-checklist.md";
  const REPO_URL = "https://github.com/tester/new-app";
  const DOCS_URL = `${REPO_URL}/blob/main/docs`;
  const HOW_TO_OPEN_IT = "bash scripts/open-first-deploy-issue.sh";
  const FAKE_GH = `#!/bin/bash
case "$1 $2" in
  "api user") echo tester ;;
  "repo create")
    [ -z "$CREATE_FAILS" ] || { echo "GraphQL: something went wrong" >&2; exit 1; }
    git remote add origin "${REPO_URL}.git"
    [ -z "$PUSH_FAILS" ] || { echo "remote: refused" >&2; exit 1; }
    git push -q origin HEAD ;;
  "repo view")
    [ -n "$REPO_EXISTS" ] || git remote get-url origin >/dev/null 2>&1 || exit 1
    echo "${REPO_URL}" ;;
  "label create") echo "$3" >> "$LABELS" ;;
  "issue list") [ ! -f "$ISSUES" ] || echo "Before the first deploy" ;;
  "issue create")
    [ -z "$ISSUE_FAILS" ] || { echo "issues are disabled" >&2; exit 1; }
    printf '%s\\0' "$@" >> "$ISSUES" ;;
esac
`;
  let sandbox: string;

  beforeEach(() => {
    sandbox = mkdtempSync(join(tmpdir(), "create-project-issue-"));
    const template = join(sandbox, "template");
    const write = (path: string, content: string, mode = 0o644) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, { mode });
    };
    write(join(template, "package.json"), "{}\n");
    for (const file of [
      ".gitattributes",
      "CLAUDE.md",
      CHECKLIST,
      "supabase/config.toml",
      "supabase/functions/.env.example",
      "apps/web/.env.example",
      "scripts/create-project.sh",
      "scripts/local-ports.sh",
      "scripts/open-first-deploy-issue.sh",
    ]) {
      write(join(template, file), readCheckout(file));
    }
    write(join(sandbox, "bin/gh"), FAKE_GH, 0o755);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: template, env: gitEnv });
    git("init", "-q", "--bare", join(sandbox, "remote.git"));
    git("init", "-q", "-b", "main");
    git("add", ".");
    git("commit", "-q", "-m", "template");
  });
  afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

  const environment = (env: Record<string, string> = {}) => ({
    ...gitEnv,
    HOME: join(sandbox, "home"),
    PATH: `${join(sandbox, "bin")}:${process.env.PATH}`,
    ISSUES: join(sandbox, "issues"),
    LABELS: join(sandbox, "labels"),
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: `url.${join(sandbox, "remote.git")}.insteadOf`,
    GIT_CONFIG_VALUE_0: `${REPO_URL}.git`,
    ...env,
  });
  const create = (env: Record<string, string> = {}, flags: string[] = []) =>
    execFileSync(
      "bash",
      [join(sandbox, "template/scripts/create-project.sh"), "new-app", ...flags],
      { cwd: sandbox, env: environment(env), stdio: "pipe", encoding: "utf8" },
    );
  const openedIssue = () => {
    const issues = join(sandbox, "issues");
    return existsSync(issues) ? readFileSync(issues, "utf8").split("\0").slice(0, -1) : [];
  };

  const boxesOf = (body: string) => body.split("\n").filter((line) => line.startsWith("- "));

  it("opens in the new repo, with one box for each row of the checklist and each guide", () => {
    const template = join(sandbox, "template");
    writeFileSync(
      join(template, CHECKLIST),
      `# Checklist

| #   | Check               | How    | If you skip it |
| --- | ------------------- | ------ | -------------- |
| 1   | The domain is yours | Buy it | Nobody comes   |
| 12  | \`main\` is closed  | Ask    | It breaks      |

| Event | Alert |
| ----- | ----- |
| Error | Yes   |
`,
    );
    execFileSync("git", ["commit", "-q", "-a", "-m", "checklist"], { cwd: template, env: gitEnv });
    const output = create();
    const issue = openedIssue();
    const body = issue.pop() ?? "";
    expect(issue).toEqual([
      "issue",
      "create",
      "--repo",
      REPO_URL,
      "--title",
      "Before the first deploy",
      "--body",
    ]);

    expect(boxesOf(body)).toEqual([
      `- [ ] Connect the providers ([how](${DOCS_URL}/fork-guide.md#connect-the-providers))`,
      `- [ ] The domain is yours ([row 1](${DOCS_URL}/operations-sop/first-deploy-checklist.md))`,
      `- [ ] \`main\` is closed ([row 12](${DOCS_URL}/operations-sop/first-deploy-checklist.md))`,
      `- [ ] Go through the release checklist ([how](${DOCS_URL}/operations-sop/release-checklist.md))`,
    ]);
    expect(output).not.toContain(HOW_TO_OPEN_IT);
  });

  it("has the boxes of the real checklist", () => {
    create();
    const body = openedIssue().pop() ?? "";
    expect(boxesOf(body).length).toBeGreaterThan(10);
    expect(body).toMatch(/firewall[^]*decoy path[^]*AI model/);
  });

  it("creates the triage labels, and does nothing the second time", () => {
    create();
    const labels = () => readFileSync(join(sandbox, "labels"), "utf8").trim().split("\n");
    const triage = ["needs-triage", "needs-info", "ready-for-agent", "ready-for-human"];
    const opened = openedIssue();
    expect(labels()).toEqual(triage);

    execFileSync("bash", [join(sandbox, "home/code/new-app/scripts/open-first-deploy-issue.sh")], {
      env: environment(),
    });
    expect(openedIssue()).toEqual(opened);
    expect(labels()).toEqual(triage);
  });

  const pushedBranches = () =>
    execFileSync("git", ["branch", "--format=%(refname:short)"], {
      cwd: join(sandbox, "remote.git"),
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean);

  it("pushes main and dev, and leaves the project on dev", () => {
    create();
    const project = join(sandbox, "home/code/new-app");
    expect(pushedBranches()).toEqual(["dev", "main"]);
    expect(readFileSync(join(project, ".git/HEAD"), "utf8")).toBe("ref: refs/heads/dev\n");
  });

  it("writes and pushes nothing when the account already has a repo with that name", () => {
    expect(() => create({ REPO_EXISTS: "1" })).toThrow(/already have a GitHub repo.*new-app/);
    expect(existsSync(join(sandbox, "home"))).toBe(false);
    expect(pushedBranches()).toEqual([]);
  });

  it("stops with the error of GitHub, and pushes nothing, when it cannot create the repo", () => {
    expect(() => create({ CREATE_FAILS: "1" })).toThrow(
      /GraphQL: something went wrong[^]*has no GitHub repo/,
    );
    expect(pushedBranches()).toEqual([]);
  });

  it("says how to finish when GitHub creates the repo and refuses the push", () => {
    expect(() => create({ PUSH_FAILS: "1" })).toThrow(
      /remote: refused[^]*repo exists but is empty[^]*git push -u origin main && git checkout -b dev && git push -u origin dev && bash scripts\/open-first-deploy-issue\.sh/,
    );
  });

  it("writes nothing when git does not know who commits", () => {
    const nobody = { GIT_AUTHOR_NAME: "", GIT_COMMITTER_NAME: "", GIT_CONFIG_GLOBAL: "/dev/null" };
    expect(() => create(nobody)).toThrow(/git config --global user.name/);
    expect(existsSync(join(sandbox, "home"))).toBe(false);
  });

  it.each([
    ["GitHub refuses the issue", { ISSUE_FAILS: "1" }, []],
    ["the project has no GitHub repo", {}, ["--no-github"]],
  ])("stays closed, and the script finishes and says how to open it, when %s", (...given) => {
    const [, env, flags] = given;
    const output = create(env, flags);
    expect(openedIssue()).toEqual([]);
    expect(output).toContain("=== Done! ===");
    expect(output).toContain(HOW_TO_OPEN_IT);
  });
});

describe.each([
  ["the template ports", TEMPLATE_PORTS],
  ["a template on other ports", MOVED_TEMPLATE],
])("create-project.sh from %s", (_name, base) => {
  const templateValue = new RegExp(
    `\\b${String(base.api).slice(0, 4)}\\d\\b|\\b8083\\b|(?:localhost|127\\.0\\.0\\.1):${base.app}\\b|supabase_\\w+_pareto\\b`,
  );
  let sandbox: string;
  let project: string;
  let output: string;

  const write = (path: string, content: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };

  beforeAll(() => {
    sandbox = mkdtempSync(join(tmpdir(), "create-project-"));
    const template = join(sandbox, "template");
    const home = join(sandbox, "home");
    project = join(home, "code", "new-app");

    write(join(template, "package.json"), '{"name":"template"}\n');
    write(join(template, "docs/kept.md"), "kept\n");
    write(join(template, "excluded/tracked.md"), "excluded\n");
    write(join(template, "README.md"), "what the template is\n");
    write(join(template, "CLAUDE.md"), readCheckout("CLAUDE.md"));
    symlinkSync("CLAUDE.md", join(template, "AGENTS.md"));
    write(join(template, ".gitignore"), ".env\n");
    write(
      join(template, "supabase/config.toml"),
      configWith(readCheckout("supabase/config.toml"), base),
    );
    for (const file of ["supabase/functions/.env.example", "apps/web/.env.example"]) {
      write(join(template, file), envExampleWith(readCheckout(file), base));
    }
    for (const file of [
      ".github/workflows/web-ci.yml",
      "scripts/dev-start.sh",
      "scripts/local-ports.sh",
      ...ONLY_IN_THE_TEMPLATE,
    ]) {
      mkdirSync(dirname(join(template, file)), { recursive: true });
      copyFileSync(join(REPO_ROOT, file), join(template, file));
    }

    write(
      join(template, ".gitattributes"),
      `${readCheckout(".gitattributes")}\nexcluded export-ignore\n`,
    );

    const env = {
      ...gitEnv,
      HOME: home,
    };
    const git = (...args: string[]) => execFileSync("git", args, { cwd: template, env });
    git("init", "-q", "-b", "main");
    git("add", ".");
    git("commit", "-q", "-m", "template");
    git("update-index", "--skip-worktree", "supabase/config.toml");

    write(join(template, "supabase/functions/.env"), "DUMMY_SECRET=planted\n");
    write(join(template, "untracked-notes.txt"), "planted\n");
    write(
      join(template, "supabase/config.toml"),
      'project_id = "local-only"\n[api]\nport = 54999\n',
    );

    output = execFileSync(
      "bash",
      [join(template, "scripts/create-project.sh"), "new-app", "--no-github"],
      { env, stdio: "pipe", encoding: "utf8" },
    );
  }, 30_000);

  afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

  it("copies the tracked files, and says from which branch and commit", () => {
    const head = execFileSync("git", ["log", "-1", "--format=%h"], {
      cwd: join(sandbox, "template"),
      encoding: "utf8",
    });
    expect(output).toContain(`From main at ${head.trim()} `);
    expect(existsSync(join(project, "docs/kept.md"))).toBe(true);
    expect(existsSync(join(project, "scripts/dev-start.sh"))).toBe(true);
  });

  it.each(ONLY_IN_THE_TEMPLATE)("does not copy %s, which only makes projects", (file) => {
    expect(existsSync(join(project, file))).toBe(false);
  });

  it("does not copy a gitignored secret file", () => {
    expect(existsSync(join(project, "supabase/functions/.env"))).toBe(false);
  });

  it("does not copy an untracked file", () => {
    expect(existsSync(join(project, "untracked-notes.txt"))).toBe(false);
  });

  it("does not copy a tracked path marked export-ignore", () => {
    expect(existsSync(join(project, "excluded/tracked.md"))).toBe(false);
  });

  it.each(["CLAUDE.md", "AGENTS.md"])("asks in %s what the project is for", (file) => {
    const rules = readFileSync(join(project, file), "utf8");
    const [, purpose = "", ...rest] = rules.split(/^## /m);
    const [, , ...restOfTheTemplate] = readCheckout("CLAUDE.md").split(/^## /m);
    expect(purpose).toMatch(/^Purpose\n\n<FILL_IN: .*>\n\n$/);
    expect(rest).toEqual(restOfTheTemplate);
  });

  it("gives the project its own README", () => {
    const readme = readFileSync(join(project, "README.md"), "utf8");
    expect(readme).toMatch(/^# new-app\n/);
    expect(readme).not.toContain("template");
    expect(readme).toContain("`jq`");
  });

  it("copies the committed config, not local edits hidden by skip-worktree", () => {
    const config = readFileSync(join(project, "supabase/config.toml"), "utf8");
    expect(config).toContain('project_id = "new-app"');
    expect(config).not.toContain("54999");
  });

  it.each(FILES_WITH_PORTS)("leaves no template port in %s", (file) => {
    const leftovers = readFileSync(join(project, file), "utf8")
      .split("\n")
      .filter((line) => templateValue.test(line));
    expect(leftovers).toEqual([]);
  });

  it("points the email hook at the API port", () => {
    const config = readFileSync(join(project, "supabase/config.toml"), "utf8");
    expect(config).toContain(`[api]\nenabled = true\nport = ${base.api + 100}\n`);
    expect(config).toContain(`host.docker.internal:${base.api + 100}/functions/v1/send-email-hook`);
  });

  it("gives the example env file and the summary the assigned addresses", () => {
    const appEnv = readFileSync(join(project, "apps/web/.env.example"), "utf8");
    expect(appEnv).toContain(`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:${base.api + 100}\n`);
    expect(appEnv).toContain(`NEXT_PUBLIC_SITE_URL=http://localhost:${base.app + 10}\n`);
    expect(output).toContain(`Supabase API: 127.0.0.1:${base.api + 100}\n`);
    expect(output).toContain(`Supabase DB:  127.0.0.1:${base.api + 101}\n`);
    expect(output).toContain(`Studio:       127.0.0.1:${base.api + 102}\n`);
    expect(output).toContain(`Next.js:      localhost:${base.app + 10}\n`);
  });
});
