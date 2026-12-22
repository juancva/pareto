// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REPO_ROOT = resolve(__dirname, "../../../../..");
const FILES_WITH_PORTS = [
  "supabase/config.toml",
  "supabase/functions/.env.example",
  "apps/web/.env.example",
  ".github/workflows/web-ci.yml",
];
const TEMPLATE_VALUE =
  /\b5432\d\b|\b8083\b|(?:localhost|127\.0\.0\.1):3000\b|supabase_\w+_pareto\b/;

describe("create-project.sh", () => {
  let sandbox: string;
  let project: string;

  const write = (path: string, content: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };

  beforeAll(() => {
    sandbox = mkdtempSync(join(tmpdir(), "create-project-"));
    const template = join(sandbox, "template");
    const bin = join(sandbox, "bin");
    const home = join(sandbox, "home");
    project = join(home, "code", "new-app");

    write(join(template, "package.json"), '{"name":"template"}\n');
    write(join(template, "docs/kept.md"), "kept\n");
    write(join(template, "excluded/tracked.md"), "excluded\n");
    write(join(template, ".templateignore"), "excluded\n");
    write(join(template, ".gitignore"), ".env\n");
    for (const file of [
      ...FILES_WITH_PORTS,
      "scripts/create-project.sh",
      "scripts/dev-start.sh",
      "scripts/local-ports.sh",
    ]) {
      mkdirSync(dirname(join(template, file)), { recursive: true });
      copyFileSync(join(REPO_ROOT, file), join(template, file));
    }

    for (const command of ["docker", "supabase", "pnpm"]) {
      write(join(bin, command), "#!/bin/sh\nexit 0\n");
      chmodSync(join(bin, command), 0o755);
    }

    const env = {
      ...process.env,
      HOME: home,
      PATH: `${bin}:${process.env.PATH}`,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
    };
    const git = (...args: string[]) => execFileSync("git", args, { cwd: template, env });
    git("init", "-q");
    git("add", ".");
    git("commit", "-q", "-m", "template");
    git("update-index", "--skip-worktree", "supabase/config.toml");

    write(join(template, "supabase/functions/.env"), "DUMMY_SECRET=planted\n");
    write(join(template, "untracked-notes.txt"), "planted\n");
    write(
      join(template, "supabase/config.toml"),
      'project_id = "local-only"\n[api]\nport = 54999\n',
    );

    execFileSync("bash", [join(template, "scripts/create-project.sh"), "new-app", "--no-github"], {
      env,
      stdio: "pipe",
    });
  }, 30_000);

  afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

  it("copies the tracked files", () => {
    expect(existsSync(join(project, "docs/kept.md"))).toBe(true);
    expect(existsSync(join(project, "scripts/create-project.sh"))).toBe(true);
  });

  it("does not copy a gitignored secret file", () => {
    expect(existsSync(join(project, "supabase/functions/.env"))).toBe(false);
  });

  it("does not copy an untracked file", () => {
    expect(existsSync(join(project, "untracked-notes.txt"))).toBe(false);
  });

  it("does not copy a tracked path listed in .templateignore", () => {
    expect(existsSync(join(project, "excluded/tracked.md"))).toBe(false);
  });

  it("copies the committed config, not local edits hidden by skip-worktree", () => {
    const config = readFileSync(join(project, "supabase/config.toml"), "utf8");
    expect(config).toContain('project_id = "new-app"');
    expect(config).not.toContain("54999");
  });

  it.each(FILES_WITH_PORTS)("leaves no template port in %s", (file) => {
    const leftovers = readFileSync(join(project, file), "utf8")
      .split("\n")
      .filter((line) => TEMPLATE_VALUE.test(line));
    expect(leftovers).toEqual([]);
  });

  it("points the email hook at the API port", () => {
    const config = readFileSync(join(project, "supabase/config.toml"), "utf8");
    expect(config).toMatch(/\[api\]\nenabled = true\nport = 54331\n/);
    expect(config).toContain("host.docker.internal:54331/functions/v1/send-email-hook");
  });
});
