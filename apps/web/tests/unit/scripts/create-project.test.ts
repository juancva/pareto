// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configWith,
  envExampleWith,
  type Ports,
  readCheckout,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";
import { findUnfinishedSetup } from "@/lib/unfinished-setup";
import { brand } from "@/lib/brand";
import { commitAll, fakeCommand, git, pathWith, writeFile } from "../../utils/script-sandbox";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const CONFIG = "supabase/config.toml";
const ENV_EXAMPLES = ["supabase/functions/.env.example", "apps/web/.env.example"];
const WEB_CI = ".github/workflows/web-ci.yml";
const ONLY_IN_THE_TEMPLATE = [
  ".claude/skills/start-here/SKILL.md",
  ".gitattributes",
  "apps/web/tests/unit/scripts/create-project.test.ts",
  "scripts/create-project.sh",
];
const EXCLUDED_BY_THE_DEVELOPER = ["CLAUDE.md", "supabase/migrations/1_a.sql", "deno.lock"];
const BASE: Ports = { api: 55321, inspector: 8083, app: 4000 };
const REPO_URL = "https://github.com/tester/new-app";
const FAKE_GH = `echo "$*" >> "$GH_CALLS"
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
  "issue create")
    [ -z "$ISSUE_FAILS" ] || { echo "issues are disabled" >&2; exit 1; }
    touch "$HOME/issue" ;;
esac`;

let sandbox: string;
let bin: string;
let template: string;
let home: string;

const newHome = () => mkdtempSync(join(sandbox, "home-"));
const projectOf = (name: string) => join(home, "code", name);
const configOf = (name: string) => join(projectOf(name), CONFIG);

function createFrom(from: string, name: string, flags: string[], env: Record<string, string> = {}) {
  return execFileSync("bash", [join(from, "scripts/create-project.sh"), name, ...flags], {
    cwd: sandbox,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.test",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.test",
      HOME: home,
      PATH: pathWith(bin),
      GH_CALLS: join(home, "gh-calls"),
      ...env,
    },
    stdio: "pipe",
    encoding: "utf8",
  });
}
const createProject = (name: string) => createFrom(template, name, ["--no-github"]);

beforeAll(() => {
  sandbox = mkdtempSync(join(tmpdir(), "create-project-"));
  bin = join(sandbox, "bin");
  template = join(sandbox, "template");
  for (const command of ["docker", "supabase", "pnpm", "rsync"]) {
    fakeCommand(bin, command, "exit 1");
  }
  fakeCommand(bin, "gh", FAKE_GH);

  const files: Record<string, string> = {
    "package.json": '{"name":"template"}\n',
    "README.md": "what the template is\n",
    "docs/kept.md": "kept\n",
    "excluded/tracked.md": "excluded\n",
    "supabase/migrations/1_a.sql": "select 1;\n",
    "deno.lock": "{}\n",
    ".gitignore": ".env\n",
    [CONFIG]: configWith(readCheckout(CONFIG), BASE),
  };
  for (const file of ENV_EXAMPLES) files[file] = envExampleWith(readCheckout(file), BASE);
  for (const file of [
    ...ONLY_IN_THE_TEMPLATE,
    "CLAUDE.md",
    WEB_CI,
    "docs/operations-sop/first-deploy-checklist.md",
    "scripts/dev-start.sh",
    "scripts/local-ports.sh",
    "scripts/open-first-deploy-issue.sh",
  ]) {
    files[file] = readCheckout(file);
  }
  files[".gitattributes"] += "\nexcluded export-ignore\n";
  for (const [file, content] of Object.entries(files)) writeFile(join(template, file), content);
  symlinkSync("CLAUDE.md", join(template, "AGENTS.md"));
  commitAll(template);

  git(template, "update-index", "--skip-worktree", CONFIG);
  writeFile(join(template, CONFIG), 'project_id = "pareto"\n[api]\nport = 54999\n');
  writeFile(join(template, "supabase/functions/.env"), "DUMMY_SECRET=planted\n");
  writeFile(join(template, "untracked-notes.txt"), "planted\n");
});
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

describe("a new project", () => {
  let project: string;
  let output: string;

  beforeAll(() => {
    home = newHome();
    project = projectOf("new-app");
    writeFile(join(home, "git-template/info/exclude"), "deno.lock\n");
    writeFile(join(home, "excludes"), "CLAUDE.md\n*.sql\n");
    writeFile(
      join(home, ".gitconfig"),
      `[core]\nexcludesFile = ${home}/excludes\n[init]\ntemplateDir = ${home}/git-template\n`,
    );
    output = createProject("new-app");
  });
  const read = (file: string) => readFileSync(join(project, file), "utf8");

  it("says from which branch and commit it comes", () => {
    const head = git(template, "log", "-1", "--format=%h").trim();
    expect(output).toContain(`From main at ${head} `);
  });

  it("has in its first commit every file of the template, whatever the developer excludes from git", () => {
    const onlyThere = [...ONLY_IN_THE_TEMPLATE, "excluded/tracked.md"];
    const tracked = git(template, "ls-files").split("\n");
    const committed = git(project, "ls-tree", "-r", "--name-only", "main").split("\n");
    expect(committed).toEqual(tracked.filter((file) => !onlyThere.includes(file)));
    expect(tracked).toEqual(expect.arrayContaining([...onlyThere, ...EXCLUDED_BY_THE_DEVELOPER]));
  });

  it("has no secret and no untracked file of the template", () => {
    expect(existsSync(join(project, "supabase/functions/.env"))).toBe(false);
    expect(existsSync(join(project, "untracked-notes.txt"))).toBe(false);
  });

  it.each(["CLAUDE.md", "AGENTS.md"])("asks in %s what the project is for", (file) => {
    const [, purpose = "", ...rest] = read(file).split(/^## /m);
    const [, , ...restOfTheTemplate] = readCheckout("CLAUDE.md").split(/^## /m);
    expect(purpose).toMatch(/^Purpose\n\n<FILL_IN: .*>\n\n$/);
    expect(rest).toEqual(restOfTheTemplate);
  });

  it("has its own name and README", () => {
    expect(JSON.parse(read("package.json")).name).toBe("new-app");
    expect(read("README.md")).toMatch(/^# new-app\n/);
    expect(read("README.md")).not.toContain("template");
    expect(read("README.md")).toContain("docs/operations-sop/local-setup.md");
  });

  it("has the committed config on its own ports, not the local edits that skip-worktree hides", () => {
    const own = { api: BASE.api + 100, inspector: BASE.inspector + 100, app: BASE.app + 10 };
    expect(read(CONFIG)).toBe(configWith(readCheckout(CONFIG), own, "new-app"));
    for (const file of ENV_EXAMPLES)
      expect(read(file)).toBe(envExampleWith(readCheckout(file), own));
    expect(output).toContain(`Supabase API: 127.0.0.1:${own.api}\n`);
    expect(output).toContain(`Supabase DB:  127.0.0.1:${own.api + 1}\n`);
    expect(output).toContain(`Studio:       127.0.0.1:${own.api + 2}\n`);
    expect(output).toContain(`Next.js:      localhost:${own.app}\n`);
  });

  it.each([CONFIG, ...ENV_EXAMPLES, WEB_CI])("has no address of the template in %s", (file) => {
    const addressOf = ({ api, inspector, app }: Ports) =>
      `\\b${String(api).slice(0, 4)}\\d\\b|\\b${inspector}\\b|(?:localhost|127\\.0\\.0\\.1):${app}\\b`;
    const ofTheTemplate = new RegExp(
      `${addressOf(TEMPLATE_PORTS)}|${addressOf(BASE)}|supabase_\\w+_pareto\\b`,
    );
    expect(
      read(file)
        .split("\n")
        .filter((line) => ofTheTemplate.test(line)),
    ).toEqual([]);
  });

  it("without GitHub, touches no repo and says every step to publish it later", () => {
    expect(existsSync(join(home, "gh-calls"))).toBe(false);
    expect(output).toContain("=== Done! ===");
    expect(output).toMatch(
      /gh repo create new-app --private --source=\. && git push -u origin main && git push -u origin dev && git push origin dev:staging && bash scripts\/setup-security\.sh && bash scripts\/open-first-deploy-issue\.sh/,
    );
  });
});

it("cannot go to production with the brand and the images that this template has today", () => {
  const project = mkdtempSync(join(sandbox, "unfinished-"));
  writeFile(join(project, "package.json"), '{"name":"new-app"}');
  for (const file of [
    CONFIG,
    "apps/web/components/app-logo.tsx",
    "apps/web/app/favicon.ico",
    "apps/web/app/opengraph-image.png",
    join("apps/web/public", brand.emailLogoPath),
  ]) {
    cpSync(join(REPO_ROOT, file), join(project, file));
  }
  expect(findUnfinishedSetup(project, { brand, turnstileSiteKey: null })).toEqual([
    expect.stringContaining("app name"),
    expect.stringContaining("support email"),
    expect.stringContaining("app-logo.tsx"),
    expect.stringContaining("favicon.ico"),
    expect.stringContaining("opengraph-image.png"),
    expect.stringContaining(brand.emailLogoPath),
    expect.stringContaining("[remotes.production]"),
    expect.stringContaining("NEXT_PUBLIC_TURNSTILE_SITE_KEY"),
  ]);
});

describe("the ports of a new project", () => {
  beforeEach(() => {
    home = newHome();
  });

  const at = (offset: number): Ports => ({
    api: BASE.api + offset,
    inspector: BASE.inspector + offset,
    app: BASE.app + offset / 10,
  });
  const addProject = (folder: string, ports: Ports, name = folder, extra = "") =>
    writeFile(configOf(folder), configWith(readCheckout(CONFIG), ports, name) + extra);
  const portsInEverySlot = (name: string) => {
    const config = readFileSync(configOf(name), "utf8");
    const ports = [...config.matchAll(/^\s*\w*port = (\d+)/gm)].map(([, port]) => Number(port));
    const app = Number(/^site_url = .*:(\d+)/m.exec(config)?.[1]);
    return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((slot) => [
      app + slot,
      ...ports.map((port) => port + slot * 10),
    ]);
  };
  const expectNoSharedPort = (name: string, other: string) => {
    const taken = new Set(portsInEverySlot(other));
    expect(portsInEverySlot(name).filter((port) => taken.has(port))).toEqual([]);
  };

  it("are free in every worktree slot, next to a project that moved its ports and a new one", () => {
    const longest = "a".repeat(38);
    const moved = { api: BASE.api + 190, inspector: BASE.inspector + 550, app: BASE.app + 35 };
    addProject("moved", moved, "moved", `\n[new_service]\nport = ${BASE.api + 750}\n`);
    createProject(longest);
    createProject("shop-10");
    expect(portsInEverySlot(longest)).toContain(BASE.api + 900);
    expectNoSharedPort(longest, "moved");
    expectNoSharedPort("shop-10", longest);
  });

  it("stop with a clear message when the block would pass the last port", () => {
    addProject("existing", { ...at(0), api: 65400 });
    expect(() => createProject("new-app")).toThrow(/would pass port 65535.*65400/);
  });

  it("are not written over a folder that already holds work", () => {
    writeFile(join(home, "code/new-app/README.md"), "my own work");
    expect(() => createProject("new-app")).toThrow(/exists and is not empty/);
    expect(readFileSync(join(home, "code/new-app/README.md"), "utf8")).toBe("my own work");
  });

  it.each([
    ["../shop", /letters, digits/],
    ["shop-1", /ends in -1 to -9.*worktree/],
  ])("are not given to the name %s, and nothing is written", (name, reason) => {
    expect(() => createProject(name)).toThrow(reason);
    expect(existsSync(join(home, "code"))).toBe(false);
  });

  it.each([
    ["shop", "shop-1"],
    ["pareto", "another"],
  ])("are not given to %s when a project in another folder is %s", (name, existing) => {
    addProject("renamed-folder", at(100), existing);
    expect(() => createProject(name)).toThrow(/share.*database/);
    expect(existsSync(projectOf(name))).toBe(false);
  });
});

describe("a template that is not ready", () => {
  let changed: string;

  beforeEach(() => {
    home = newHome();
    changed = join(home, "template");
    cpSync(template, changed, { recursive: true, verbatimSymlinks: true });
  });

  it("is copied from a branch other than main only when asked", () => {
    git(changed, "checkout", "-q", "-b", "feat/x");
    expect(() => createFrom(changed, "new-app", ["--no-github"])).toThrow(
      /on feat\/x, not on main.*--any-branch/,
    );
    expect(existsSync(projectOf("new-app"))).toBe(false);
    createFrom(changed, "new-app", ["--no-github", "--any-branch"]);
    expect(existsSync(configOf("new-app"))).toBe(true);
  });

  it("stops when its .gitignore would leave out one of its own files", () => {
    writeFile(join(changed, ".gitignore"), "kept.md\n");
    git(changed, "commit", "-q", "-m", "ignore", ".gitignore");
    expect(() => createFrom(changed, "new-app", ["--no-github"])).toThrow(
      /not in the first commit[^]*docs\/kept\.md/,
    );
  });
});

describe("the GitHub repo of a new project", () => {
  const HOW_TO_OPEN_THE_ISSUE = "bash scripts/open-first-deploy-issue.sh";
  let remote: string;

  beforeEach(() => {
    home = newHome();
    remote = join(home, "remote.git");
    mkdirSync(remote);
    git(remote, "init", "-q", "--bare", "--template=");
  });

  const create = (env: Record<string, string> = {}) =>
    createFrom(template, "new-app", [], {
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: `url.${remote}.insteadOf`,
      GIT_CONFIG_VALUE_0: `${REPO_URL}.git`,
      ...env,
    });
  const hasOpenedIssue = () => existsSync(join(home, "issue"));
  const pushedBranches = () =>
    git(remote, "branch", "--format=%(refname:short)").split("\n").filter(Boolean);

  it("gets main, dev, staging and the first issue, and the project stays on dev", () => {
    expect(create()).not.toContain(HOW_TO_OPEN_THE_ISSUE);
    expect(hasOpenedIssue()).toBe(true);
    expect(pushedBranches()).toEqual(["dev", "main", "staging"]);
    expect(readFileSync(join(projectOf("new-app"), ".git/HEAD"), "utf8")).toBe(
      "ref: refs/heads/dev\n",
    );
  });

  it("writes and pushes nothing when the account already has a repo with that name", () => {
    expect(() => create({ REPO_EXISTS: "1" })).toThrow(/already have a GitHub repo.*new-app/);
    expect(existsSync(join(home, "code"))).toBe(false);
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
      /remote: refused[^]*repo exists but is empty[^]*git push -u origin main && git checkout -b dev && git push -u origin dev && git push origin dev:staging && bash scripts\/setup-security\.sh && bash scripts\/open-first-deploy-issue\.sh/,
    );
  });

  it("writes nothing when git does not know who commits", () => {
    const nobody = { GIT_AUTHOR_NAME: "", GIT_COMMITTER_NAME: "", GIT_CONFIG_GLOBAL: "/dev/null" };
    expect(() => create(nobody)).toThrow(/git config --global user.name/);
    expect(existsSync(join(home, "code"))).toBe(false);
  });

  it("finishes and says how to open the issue when GitHub refuses it", () => {
    const output = create({ ISSUE_FAILS: "1" });
    expect(hasOpenedIssue()).toBe(false);
    expect(output).toContain("=== Done! ===");
    expect(output).toContain(HOW_TO_OPEN_THE_ISSUE);
  });
});
