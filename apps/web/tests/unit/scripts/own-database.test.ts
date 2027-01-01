// @vitest-environment node
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import {
  configOfSlot,
  configWith,
  readCheckout,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";
import { commitAll, fakeCommand, git, pathWith, writeFile } from "../../utils/script-sandbox";

vi.setConfig({ testTimeout: 30_000 });

const CONFIG = "supabase/config.toml";
const FUNCTIONS_ENV = "supabase/functions/.env";
const CAPTURE_OFF = "LOCAL_EMAIL_CAPTURE=false\n";

const CLI = "9.8.7";
const SEED = "true ./seed.sql";

let sandbox: string;
let bin: string;
let calls: string;
let clone: string;
let worktree: string;
let worktreeWithSlot: string;

const read = (path: string) => readFileSync(path, "utf8");
const run = (cwd: string, command: string, args: string[], env: Record<string, string> = {}) =>
  execFileSync(command, args, {
    cwd,
    env: { ...process.env, ...env, PATH: pathWith(bin) },
    encoding: "utf8",
    stdio: "pipe",
  });
const emailMode = (checkout: string, mode: string, env: Record<string, string> = {}) =>
  run(sandbox, "bash", [join(checkout, "scripts/email-mode.sh"), mode], env);
const committed = configWith(readCheckout(CONFIG), TEMPLATE_PORTS);
const own = configOfSlot(committed, 2);

beforeAll(() => {
  sandbox = mkdtempSync(join(tmpdir(), "own-database-"));
  bin = join(sandbox, "bin");
  calls = join(sandbox, "calls");
  clone = join(sandbox, "clone");
  worktree = join(sandbox, "worktree");
  worktreeWithSlot = join(sandbox, "worktree-with-slot");
  writeFile(join(clone, CONFIG), committed);
  writeFile(join(clone, ".gitignore"), `${FUNCTIONS_ENV}\n`);
  for (const file of [
    "scripts/email-mode.sh",
    "scripts/gen-types.sh",
    "scripts/local-ports.sh",
    "scripts/supabase.sh",
    "scripts/check-migration-markers.mjs",
    "scripts/deploy-migrations.mjs",
  ]) {
    cpSync(join(REPO_ROOT, file), join(clone, file));
  }
  writeFile(join(clone, ".github/workflows/web-ci.yml"), `env:\n  SUPABASE_CLI: "${CLI}"\n`);
  writeFile(join(clone, "supabase/migrations/20260101000000_first.sql"), "select 1;");
  commitAll(clone);
  for (const linked of [worktree, worktreeWithSlot]) {
    git(clone, "worktree", "add", "-q", "--detach", linked);
  }
});
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

beforeEach(() => {
  rmSync(calls, { force: true });
  for (const command of ["supabase", "docker", "pnpm", "npx"]) {
    fakeCommand(bin, command, `echo "${command} $*" >> "${calls}"\nexit 1`);
  }
  writeFile(join(worktreeWithSlot, CONFIG), own);
  for (const checkout of [clone, worktree, worktreeWithSlot]) {
    writeFile(join(checkout, FUNCTIONS_ENV), CAPTURE_OFF);
  }
});

describe("email-mode.sh", () => {
  it("refuses a worktree without a slot before it writes or calls anything", () => {
    expect(() => emailMode(worktree, "mailpit")).toThrow(/database of the main checkout/);
    expect(existsSync(calls)).toBe(false);
    expect(git(worktree, "status", "--porcelain")).toBe("");
    expect(read(join(worktree, FUNCTIONS_ENV))).toBe(CAPTURE_OFF);
  });

  it("goes on in a worktree with a slot", () => {
    expect(() => emailMode(worktreeWithSlot, "mailpit")).toThrow();
    expect(read(calls)).toBe("pnpm supabase:stop\n");
  });

  it.each([
    ["is missing", "ENV=preview"],
    ["is empty", "LOCAL_EMAIL_CAPTURE=\nENV=preview\n"],
    ["is there twice", "LOCAL_EMAIL_CAPTURE=true\nexport LOCAL_EMAIL_CAPTURE=false\n"],
  ])("turns the capture on when the setting %s", (_what, file) => {
    writeFile(join(clone, FUNCTIONS_ENV), file);
    fakeCommand(bin, "pnpm", "exit 0");
    expect(() => emailMode(clone, "assert")).toThrow(
      /pnpm email:mailpit[^]*E2E=1 pnpm turbo test:e2e --filter=@repo\/web/,
    );
    emailMode(clone, "mailpit");
    expect(functionsEnv()).toMatch(/^LOCAL_EMAIL_CAPTURE=true$/m);
    expect(functionsEnv()).not.toContain("LOCAL_EMAIL_CAPTURE=false");
    expect(() => emailMode(clone, "assert")).not.toThrow();
  });

  const CAPTURE_ON = "LOCAL_EMAIL_CAPTURE=true\nRESEND_API_KEY=re_x\nEMAIL_REDIRECT_TO=a@b.co\n";
  const functionsEnv = () => read(join(clone, FUNCTIONS_ENV));

  it.each([
    ["the file, on the way to Resend", `${CAPTURE_ON}ENV="production"\n`, {}],
    ["the file, already in Resend", `${CAPTURE_OFF}ENV=production\n`, {}],
    ["the shell", CAPTURE_ON, { ENV: "production" }],
  ])("refuses to send to real people when ENV=production is in %s", (_where, file, env) => {
    writeFile(join(clone, FUNCTIONS_ENV), file);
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
    writeFile(join(clone, FUNCTIONS_ENV), CAPTURE_ON);
    fakeCommand(
      bin,
      "pnpm",
      `[ "$1" != supabase:${step} ] || { echo "docker says no" >&2; exit 1; }`,
    );
    expect(() => emailMode(clone, "resend")).toThrow(message);
    expect(functionsEnv()).toBe(file);
  });
});

describe("local-ports.sh --own-database", () => {
  it.each([
    ["the project_id of main", own.replace('"pareto-2"', '"pareto"')],
    ["the API port of main", own.replace("port = 54341", "port = 54321")],
    ["the database port of main", own.replace("port = 54342", "port = 54322")],
    ["the email hook of main", own.replace("internal:54341", "internal:54321")],
    ["the app address of main", own.replace(/(?<=^site_url = .*:)3002/m, "3000")],
  ])("refuses a marked config with %s", (_what, config) => {
    expect(config).not.toBe(own);
    writeFile(join(worktreeWithSlot, CONFIG), config);
    expect(() =>
      run(worktreeWithSlot, "bash", ["scripts/local-ports.sh", "--own-database"]),
    ).toThrow(/is not the one of slot 2[^]*git checkout supabase\/config\.toml/);
  });
});

describe("a command of package.json that uses the local database", () => {
  const pnpm = (checkout: string, name: string, args = "") =>
    run(checkout, "sh", [
      "-c",
      `${JSON.parse(readCheckout("package.json")).scripts[name]} ${args}`,
    ]);
  const reached = (args: string) => `npx --yes --loglevel=error supabase@${CLI} ${args}\n`;

  it.each([
    ["supabase:start", "", "start"],
    ["supabase:reset", "", "db reset"],
    ["supabase:migration:up", "", "migration up"],
    ["supabase:stop", "", "stop"],
    ["supabase:gen:types", "", "gen types typescript --local"],
    ["supabase", "migrations up", "migrations up"],
    ["supabase", "storage rm -r ss:///x", "storage rm -r ss:///x"],
    ["supabase", "--debug stop", "--debug stop"],
  ])("reaches Supabase only from a checkout with its own: %s %s", (name, args, supabaseArgs) => {
    expect(() => pnpm(worktree, name, args)).toThrow(/database of the main checkout/);
    expect(existsSync(calls)).toBe(false);
    expect(() => pnpm(clone, name, args)).toThrow();
    expect(read(calls)).toBe(reached(supabaseArgs));
  });

  it.each(["stop --no-backup --project-id pareto-3", "status", "migration new add_table"])(
    "runs without one when it does not touch it: supabase %s",
    (args) => {
      expect(() => pnpm(worktree, "supabase", args)).toThrow();
      expect(read(calls)).toBe(reached(args));
    },
  );
});

describe("a hosted command", () => {
  const supabase = (args: string) => run(clone, "sh", ["-c", `bash scripts/supabase.sh ${args}`]);

  it.each([
    "functions deploy",
    "secrets set A=b",
    "config push",
    "db push --remote",
    "db push --remote abcdefghijklmnopqrst",
    "db push --linked",
    "--workdir . secrets list",
  ])("reaches nothing until it names its project: supabase %s", (args) => {
    expect(() => supabase(args)).toThrow(/whichever project is linked.*--remote=<ref>/);
    expect(existsSync(calls)).toBe(false);
  });

  it.each([
    "functions deploy --remote=abcdefghijklmnopqrst",
    "secrets --help",
    "functions serve",
    "migration new secrets",
    "functions new domains",
    "db query 'select * from branches limit 1'",
  ])("goes on when it names its project or needs none: supabase %s", (args) => {
    expect(() => supabase(args)).toThrow();
    expect(read(calls)).toContain(args.replaceAll("'", ""));
  });
});

describe("a hosted deploy of migrations", () => {
  const REMOTE = "--remote=abcdefghijklmnopqrst";
  const FIRST = "20260101000000_first.sql";
  const SECOND = "20260102000000_second.sql";
  const migrations = () => join(clone, "supabase/migrations");
  const manifest = () => join(clone, "supabase/deployed-migrations.json");
  const recorded = () => Object.keys(JSON.parse(read(manifest())));
  const supabase = (args: string) => run(clone, "sh", ["-c", `bash scripts/supabase.sh ${args}`]);
  const check = () => run(clone, "node", ["scripts/check-migration-markers.mjs"]);

  const asJson = (value: unknown) => `echo '${JSON.stringify(value)}'`;
  const listOf = (versions: string[]) =>
    asJson({ migrations: versions.map((remote) => ({ remote })) });

  function hostedProject({
    before = {},
    after = [],
    deploy = "true",
    listStatusAfter = 0,
  }: {
    before?: Record<string, string | string[]>;
    after?: string[];
    deploy?: string;
    listStatusAfter?: number;
  }) {
    const deployed = join(sandbox, "deployed");
    rmSync(deployed, { force: true });
    const rows = Object.entries(before).map(([version, sql]) => ({
      version,
      statements: [sql].flat(),
    }));
    fakeCommand(
      bin,
      "npx",
      `echo "$*" >> "${calls}"
case " $* " in
  *" migration list "*) if [ -e "${deployed}" ]; then ${listOf(after)}; exit ${listStatusAfter}; fi
    ${listOf(Object.keys(before))} ;;
  *" db query "*) ${asJson({ rows })} ;;
  *) touch "${deployed}"; ${deploy} ;;
esac`,
    );
  }
  const deployCalls = () => read(calls).match(/ (db push|db reset|migrations? (up|down)) /g);

  beforeEach(() => {
    writeFile(manifest(), "{}\n");
    writeFile(join(migrations(), FIRST), "select 1;");
    writeFile(join(migrations(), SECOND), "select 2;");
  });

  it.each([
    `db push ${REMOTE}`,
    `migration up ${REMOTE}`,
    `migrations up ${REMOTE}`,
    `db reset --no-seed --last 1 ${REMOTE}`,
    `migration down --last 1 ${REMOTE}`,
    `migrations down ${REMOTE}`,
  ])("%s records what ran, and the check then refuses an edit", (command) => {
    hostedProject({ after: ["20260101000000", "20260102000000"] });
    supabase(command);
    expect(read(calls)).toMatch(
      new RegExp(`supabase@${CLI} ${command}\n.* migration list ${REMOTE} --output-format`),
    );
    expect(recorded()).toEqual([FIRST, SECOND]);
    check();
    writeFile(join(migrations(), FIRST), "select 3;");
    expect(check).toThrow(/20260101000000_first.sql: it already ran in a hosted project/);
  });

  it("needs no database of its own, and asks the history of the same project", () => {
    hostedProject({ before: { "20260101000000": "select 1" } });
    const command = `db push --include-all ${REMOTE} --password up`;
    writeFile(join(worktree, "supabase/deployed-migrations.json"), "{}");
    run(worktree, "sh", ["-c", `bash scripts/supabase.sh ${command}`]);
    expect(read(calls)).toContain(`migration list ${REMOTE} --password up --output-format`);
    expect(read(calls)).toMatch(new RegExp(` db query --read-only ${REMOTE} select `));
  });

  it("records the ones that ran before a push failed, as they were when it started", () => {
    hostedProject({
      after: ["20260101000000"],
      deploy: `echo "select 9;" > "${migrations()}/${FIRST}"; exit 3`,
    });
    expect(() => supabase(`db push ${REMOTE}`)).toThrow(expect.objectContaining({ status: 3 }));
    expect(recorded()).toEqual([FIRST]);
    expect(check).toThrow(/already ran/);
  });

  it("records the ones that ran before Ctrl-C stopped the push", () => {
    hostedProject({ after: ["20260101000000"], deploy: "kill -INT $PPID; kill -INT $$" });
    expect(() => supabase(`db push ${REMOTE}`)).toThrow();
    expect(recorded()).toEqual([FIRST]);
  });

  it("deploys nothing when a recorded migration changed", () => {
    hostedProject({ after: ["20260101000000"] });
    supabase(`db push ${REMOTE}`);
    rmSync(calls);
    writeFile(join(migrations(), FIRST), "select 3;");
    expect(() => supabase(`db push ${REMOTE}`)).toThrow(/Nothing was deployed/);
    expect(existsSync(calls)).toBe(false);
  });

  it("records them all when the push worked and the history cannot be read", () => {
    hostedProject({ deploy: `echo "select 9;" > "${migrations()}/${FIRST}"`, listStatusAfter: 1 });
    supabase(`db push ${REMOTE}`);
    expect(recorded()).toEqual([FIRST, SECOND]);
    expect(check).toThrow(/already ran/);
  });

  it("fails and says what to do when the push failed and the history cannot be read", () => {
    hostedProject({ deploy: "exit 3", listStatusAfter: 1 });
    expect(() => supabase(`db push ${REMOTE}`)).toThrow(/none of this run was recorded/);
    expect(recorded()).toEqual([]);
  });

  it("records what the project ran before there was a record, even if this deploy then fails", () => {
    hostedProject({
      before: { "20260101000000": "\nselect 1" },
      deploy: "exit 3",
      listStatusAfter: 1,
    });
    expect(() => supabase(`db push ${REMOTE}`)).toThrow(/none of this run was recorded/);
    expect(recorded()).toEqual([FIRST]);
  });

  it.each([
    ["was edited after it ran", { "20260101000000": "select 8" }, /_first.sql: the project ran/],
    ["gained a space", { "20260101000000": "select1" }, /_first.sql: the project ran/],
    ["lost its end", { "20260101000000": "select 1; select 2" }, /_first.sql: the project ran/],
    ["gained an end", { "20260101000000": "select" }, /_first.sql: the project ran/],
    ["ran from outside and has no file", { "20260103000000": "x" }, /20260103000000: .*no file/],
  ])("deploys and records nothing when a migration %s", (_what, before, message) => {
    hostedProject({ before });
    expect(() => supabase(`db push ${REMOTE}`)).toThrow(message);
    expect(deployCalls()).toBeNull();
    expect(recorded()).toEqual([]);
  });

  it("reads a file of several statements, and sees a change inside a string", () => {
    writeFile(join(migrations(), FIRST), "select $$a; b$$;\n\nselect 2;\n");
    hostedProject({ before: { "20260101000000": ["select $$a;b$$", "select 2"] } });
    expect(() => supabase(`db push ${REMOTE}`)).toThrow(/_first.sql: the project ran/);
    hostedProject({
      before: { "20260101000000": ["select $$a; b$$", "select 2"] },
      after: ["20260101000000"],
    });
    supabase(`db push ${REMOTE}`);
    expect(recorded()).toEqual([FIRST]);
  });

  it("deploys nothing when the history of the project cannot be read", () => {
    fakeCommand(bin, "npx", `echo "$*" >> "${calls}"\necho "no access"; exit 1`);
    expect(() => supabase(`db push ${REMOTE}`)).toThrow(/no access[^]*Nothing was deployed/);
    expect(deployCalls()).toBeNull();
  });

  it("refuses to check or deploy without the record", () => {
    hostedProject({});
    rmSync(manifest());
    expect(check).toThrow(/Restore supabase\/deployed-migrations.json from git/);
    expect(() => supabase(`db push ${REMOTE}`)).toThrow(/Restore supabase/);
    expect(existsSync(calls)).toBe(false);
  });

  it("records nothing on a dry run or a local push", () => {
    hostedProject({ after: ["20260101000000"] });
    supabase(`db push ${REMOTE} --dry-run`);
    supabase("db push");
    expect(recorded()).toEqual([]);
  });
});

describe("the seed, whose accounts have a public password", () => {
  const seedAskedBy = (command: string) => {
    fakeCommand(
      bin,
      "npx",
      `echo "$SUPABASE_DB_SEED_ENABLED $SUPABASE_DB_SEED_SQL_PATHS" >> "${calls}"
echo '{ "migrations": [], "rows": [] }'`,
    );
    run(clone, "sh", ["-c", command], {
      SUPABASE_DB_SEED_ENABLED: "",
      SUPABASE_DB_SEED_SQL_PATHS: "",
    });
    const asked = read(calls).trim();
    rmSync(calls);
    return asked;
  };
  const { scripts } = JSON.parse(readCheckout("package.json"));
  const steps = Object.values<{ steps: { run?: string }[] }>(
    parse(readCheckout(".github/workflows/web-ci.yml")).jobs,
  ).flatMap((job) => job.steps);
  const startsInCi = steps.flatMap(
    ({ run: script }) => script?.match(/^.*supabase\S* start\b.*$/gm) ?? [],
  );

  it("is not in the committed config, which Supabase Branching applies to every preview branch", () => {
    expect(committed).toContain("\n[db.seed]\nenabled = false\nsql_paths = []\n");
    expect(committed).not.toContain("seed.sql");
  });

  it("runs when the local database is created, on a machine and in CI", () => {
    expect(startsInCi).not.toEqual([]);
    const local = [scripts["supabase:start"], scripts["supabase:reset"], ...startsInCi];
    for (const command of local) expect([command, seedAskedBy(command)]).toEqual([command, SEED]);
    expect(existsSync(join(REPO_ROOT, "supabase", "seed.sql"))).toBe(true);
  });

  it.each(["db reset --remote=abcdefghijklmnopqrst", "--remote=abcdefghijklmnopqrst db reset"])(
    "is not asked for a hosted project: supabase %s",
    (args) => {
      writeFile(join(clone, "supabase/deployed-migrations.json"), "{}\n");
      expect(seedAskedBy(`${scripts.supabase} ${args}`)).toBe("");
    },
  );
});
