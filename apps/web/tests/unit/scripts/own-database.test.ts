// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configOfSlot,
  configWith,
  readCheckout,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";

vi.setConfig({ testTimeout: 30_000 });

const CONFIG = "supabase/config.toml";
const FUNCTIONS_ENV = "supabase/functions/.env";
const CAPTURE_OFF = "LOCAL_EMAIL_CAPTURE=false\n";

let sandbox: string;
let clone: string;
let worktree: string;
let calls: string;

const write = (path: string, content: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.test", ...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
const emailMode = (checkout: string, mode: string, env: Record<string, string> = {}) =>
  execFileSync("bash", [join(checkout, "scripts/email-mode.sh"), mode], {
    cwd: sandbox,
    env: { ...process.env, ...env, PATH: `${join(sandbox, "bin")}:${process.env.PATH}` },
    stdio: "pipe",
  });
const committed = configWith(readCheckout(CONFIG), TEMPLATE_PORTS);
const MARKER = "# WORKTREE_SLOT=2 (managed)\n";
const giveSlot = (checkout: string, config = configOfSlot(committed, 2)) => {
  write(join(checkout, CONFIG), config);
  git(checkout, "update-index", "--skip-worktree", CONFIG);
};

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "own-database-"));
  clone = join(sandbox, "clone");
  worktree = join(sandbox, "worktree");
  calls = join(sandbox, "calls");
  for (const command of ["supabase", "docker", "pnpm", "npx"]) {
    write(join(sandbox, "bin", command), `#!/bin/sh\necho "${command} $*" >> "${calls}"\nexit 1\n`);
    execFileSync("chmod", ["+x", join(sandbox, "bin", command)]);
  }
  write(join(clone, CONFIG), committed);
  write(join(clone, ".gitignore"), `${FUNCTIONS_ENV}\n`);
  for (const file of [
    "scripts/email-mode.sh",
    "scripts/gen-types.sh",
    "scripts/local-ports.sh",
    "scripts/supabase.sh",
  ]) {
    cpSync(join(REPO_ROOT, file), join(clone, file));
  }
  write(join(clone, ".github/workflows/web-ci.yml"), 'env:\n  SUPABASE_CLI: "9.8.7"\n');
  git(clone, "init", "-q", "-b", "main");
  git(clone, "add", ".");
  git(clone, "commit", "-q", "-m", "template");
  git(clone, "worktree", "add", "-q", "-b", "dev", worktree);
  for (const checkout of [clone, worktree]) write(join(checkout, FUNCTIONS_ENV), CAPTURE_OFF);
});
afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

describe("email-mode.sh", () => {
  it("refuses a worktree without a slot before it writes or calls anything", () => {
    expect(() => emailMode(worktree, "mailpit")).toThrow(/database of the main checkout/);
    expect(existsSync(calls)).toBe(false);
    expect(git(worktree, "status", "--porcelain")).toBe("");
    expect(readFileSync(join(worktree, FUNCTIONS_ENV), "utf8")).toBe(CAPTURE_OFF);
  });

  it("goes on in a worktree with a slot", () => {
    giveSlot(worktree);
    expect(() => emailMode(worktree, "mailpit")).toThrow();
    expect(readFileSync(calls, "utf8")).toContain("pnpm supabase:stop");
  });

  it("goes on in the main checkout", () => {
    git(worktree, "checkout", "-q", "--detach");
    git(clone, "checkout", "-q", "dev");
    expect(() => emailMode(clone, "mailpit")).toThrow();
    expect(readFileSync(calls, "utf8")).toContain("pnpm supabase:stop");
  });

  it.each([
    ["is missing", "ENV=preview"],
    ["is empty", "LOCAL_EMAIL_CAPTURE=\nENV=preview\n"],
    ["is there twice", "LOCAL_EMAIL_CAPTURE=true\nLOCAL_EMAIL_CAPTURE=false\n"],
  ])("turns the capture on when the setting %s", (_what, file) => {
    write(join(clone, FUNCTIONS_ENV), file);
    write(join(sandbox, "bin/pnpm"), "#!/bin/sh\n");
    expect(() => emailMode(clone, "assert")).toThrow(
      /pnpm email:mailpit[^]*E2E=1 pnpm turbo test:e2e --filter=@repo\/web/,
    );
    emailMode(clone, "mailpit");
    expect(functionsEnv()).toMatch(/^LOCAL_EMAIL_CAPTURE=true$/m);
    expect(functionsEnv()).not.toMatch(/^LOCAL_EMAIL_CAPTURE=(?!true$)/m);
    expect(() => emailMode(clone, "assert")).not.toThrow();
  });

  it("does not say it switched when another line of the file undoes it", () => {
    write(join(clone, FUNCTIONS_ENV), `${CAPTURE_OFF}export LOCAL_EMAIL_CAPTURE=false\n`);
    write(join(sandbox, "bin/pnpm"), "#!/bin/sh\n");
    expect(() => emailMode(clone, "mailpit")).toThrow(/still sets LOCAL_EMAIL_CAPTURE=false/);
  });

  const CAPTURE_ON = "LOCAL_EMAIL_CAPTURE=true\nRESEND_API_KEY=re_x\nEMAIL_REDIRECT_TO=a@b.co\n";
  const functionsEnv = () => readFileSync(join(clone, FUNCTIONS_ENV), "utf8");

  it.each([
    ["the file, on the way to Resend", `${CAPTURE_ON}ENV="production"\n`, {}],
    ["the file, already in Resend", `${CAPTURE_OFF}ENV=production\n`, {}],
    ["the shell", CAPTURE_ON, { ENV: "production" }],
  ])("refuses to send to real people when ENV=production is in %s", (_where, file, env) => {
    write(join(clone, FUNCTIONS_ENV), file);
    expect(() => emailMode(clone, "resend", env)).toThrow(/ENV=production.*real recipients/);
    expect(functionsEnv()).toBe(file);
    expect(existsSync(calls)).toBe(false);
  });

  it.each([
    ["stop", /docker says no[^]*did not stop.*mode has not changed/, CAPTURE_ON],
    [
      "start",
      /docker says no[^]*did not start.*pnpm dev:start/,
      CAPTURE_ON.replace("true", "false"),
    ],
  ])("shows why Supabase did not %s, and what became of the mode", (step, message, file) => {
    write(join(clone, FUNCTIONS_ENV), CAPTURE_ON);
    write(
      join(sandbox, "bin/pnpm"),
      `#!/bin/sh\n[ "$1" != supabase:${step} ] || { echo "docker says no" >&2; exit 1; }\n`,
    );
    expect(() => emailMode(clone, "resend")).toThrow(message);
    expect(functionsEnv()).toBe(file);
  });
});

describe("local-ports.sh --own-database", () => {
  const assertOwn = () =>
    execFileSync("bash", [join(worktree, "scripts/local-ports.sh"), "--own-database"], {
      encoding: "utf8",
      stdio: "pipe",
    });
  const own = configOfSlot(committed, 2);

  it("accepts the project_id and the ports of the slot", () => {
    giveSlot(worktree);
    expect(assertOwn()).toContain("MAILPIT_HOST=supabase_inbucket_pareto-2");
  });

  it.each([
    ["only the marker", `${MARKER}${committed}`],
    ["the project_id of main", own.replace('"pareto-2"', '"pareto"')],
    ["the project_id of another slot", own.replace('"pareto-2"', '"pareto-3"')],
    ["the ports of main", MARKER + configWith(committed, TEMPLATE_PORTS, "pareto-2")],
    ["the database port of main", own.replace("port = 54342", "port = 54322")],
  ])("refuses a marked config with %s", (_what, config) => {
    expect(config).not.toBe(own);
    giveSlot(worktree, config);
    expect(assertOwn).toThrow(/is not the one of slot 2[^]*git checkout supabase\/config\.toml/);
  });
});

const PINNED_CLI = "npx --yes --loglevel=error supabase@9.8.7";
const packageScript = (name: string) => JSON.parse(readCheckout("package.json")).scripts[name];
const runIn = (checkout: string, command: string) =>
  execFileSync("sh", ["-c", command], {
    cwd: checkout,
    env: { ...process.env, PATH: `${join(sandbox, "bin")}:${process.env.PATH}` },
    stdio: "pipe",
  });

describe.each([
  ["supabase:start", "", "start"],
  ["supabase:reset", "", "db reset"],
  ["supabase:migration:up", "", "migration up"],
  ["supabase:stop", "", "stop"],
  ["supabase:gen:types", "", "gen types typescript --local"],
  ["supabase:reset", "--workdir .", "db reset --workdir ."],
  ["supabase", "migrations up", "migrations up"],
  ["supabase", "storage rm -r ss:///x", "storage rm -r ss:///x"],
  ["supabase", "db push", "db push"],
  ["supabase", "--debug stop", "--debug stop"],
])("pnpm %s %s", (name, args, reached) => {
  const command = `${packageScript(name)} ${args}`;

  it("reaches Supabase only from a checkout with its own database", () => {
    expect(() => runIn(worktree, command)).toThrow(/database of the main checkout/);
    expect(existsSync(calls)).toBe(false);

    giveSlot(worktree);
    expect(() => runIn(worktree, command)).toThrow();
    expect(readFileSync(calls, "utf8")).toBe(`${PINNED_CLI} ${reached}\n`);
  });

  it("reaches Supabase from the main checkout", () => {
    expect(() => runIn(clone, command)).toThrow();
    expect(readFileSync(calls, "utf8")).toBe(`${PINNED_CLI} ${reached}\n`);
  });
});

it.each([
  "db push --remote=abcdefghijklmnopqrst",
  "stop --no-backup --project-id pareto-3",
  "status",
  "migration new add_table",
])("runs supabase %s from a worktree without a database, which it does not touch", (args) => {
  expect(() => runIn(worktree, `${packageScript("supabase")} ${args}`)).toThrow();
  expect(readFileSync(calls, "utf8")).toBe(`${PINNED_CLI} ${args}\n`);
});
