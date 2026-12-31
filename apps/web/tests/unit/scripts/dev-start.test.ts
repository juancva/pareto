// @vitest-environment node
import { type ChildProcess, execFileSync, spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configOfSlot,
  configWith,
  envExampleWith,
  readCheckout,
  REMOTES,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";
import { commitAll, fakeCommand, git, pathWith, writeFile } from "../../utils/script-sandbox";

vi.setConfig({ testTimeout: 30_000 });

const CONFIG = "supabase/config.toml";
const FUNCTIONS_ENV = "supabase/functions/.env";
const APP_ENV = "apps/web/.env.local";
const LOCK = ".git/dev-start-slot.lock";
const FORK = { api: 54341, inspector: 8103, app: 3002 };
const ALL_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const checkoutConfig = readCheckout(CONFIG);
const config = configWith(checkoutConfig, FORK);

let committedFork: string;
let sandbox: string;
let main: string;

const configOf = (checkout: string) => readFileSync(join(checkout, CONFIG), "utf8");
const slotOf = (checkout: string) => Number(/^# WORKTREE_SLOT=(\d) /.exec(configOf(checkout))?.[1]);
const stub = (command: string, body: string) =>
  fakeCommand(join(sandbox, "bin"), command, `${body}\nexit 0`);

function commitConfig(content: string) {
  writeFile(join(main, CONFIG), content);
  git(main, "commit", "-q", "-m", "config", CONFIG);
}

function addWorktree(path: string) {
  git(main, "worktree", "add", "-q", "--detach", join(sandbox, path));
  return join(sandbox, path);
}

function options(cwd: string, slot?: number) {
  const { DEV_PORT: _devPort, SUPABASE_WORKTREE_SLOT: _slot, ...parentEnv } = process.env;
  return {
    cwd,
    env: {
      ...parentEnv,
      PATH: pathWith(join(sandbox, "bin")),
      GIT_CEILING_DIRECTORIES: sandbox,
      ...(slot === undefined ? {} : { SUPABASE_WORKTREE_SLOT: String(slot) }),
    },
    encoding: "utf8" as const,
  };
}

const devStart = (cwd: string, slot?: number) =>
  execFileSync("bash", ["scripts/dev-start.sh"], { ...options(cwd, slot), stdio: "pipe" });

const background: ChildProcess[] = [];

function devStartInBackground(cwd: string) {
  const child = spawn("bash", ["scripts/dev-start.sh"], { ...options(cwd), detached: true });
  background.push(child);
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.resume();
  const ended = new Promise<{ code: number | null; output: string }>((resolve) =>
    child.on("close", (code) => resolve({ code, output })),
  );
  return { child, ended };
}

function signalGroup(child: ChildProcess, signal: NodeJS.Signals | 0) {
  try {
    return child.pid !== undefined && process.kill(-child.pid, signal);
  } catch {
    return false;
  }
}

const waitUntil = (condition: string) =>
  `until ${condition}; do
  kill -0 ${process.pid} 2>/dev/null || kill -KILL 0
  /bin/sleep 0.01
done`;

beforeAll(() => {
  committedFork = mkdtempSync(join(tmpdir(), "dev-start-fork-"));
  writeFile(join(committedFork, CONFIG), config);
  for (const file of ["supabase/functions/.env.example", "apps/web/.env.example"]) {
    writeFile(join(committedFork, file), envExampleWith(readCheckout(file), TEMPLATE_PORTS));
  }
  for (const file of ["scripts/dev-start.sh", "scripts/local-ports.sh"]) {
    cpSync(join(REPO_ROOT, file), join(committedFork, file));
  }
  commitAll(committedFork);
});
afterAll(() => rmSync(committedFork, { recursive: true, force: true }));

beforeEach(() => {
  sandbox = realpathSync(mkdtempSync(join(tmpdir(), "dev-start-")));
  main = join(sandbox, "main");
  cpSync(committedFork, main, { recursive: true });
  stub("curl", "echo 401");
  stub(
    "docker",
    `[ "$1" = ps ] && sed -nE 's/^project_id = "([^"]*)".*/supabase_db_\\1/p' supabase/config.toml`,
  );
  stub("lsof", "exit 1");
  stub(
    "pnpm",
    `if [ "$1" = --filter ]; then
  echo "next dev on $PORT with $NEXT_PUBLIC_SUPABASE_URL $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY $SUPABASE_SERVICE_ROLE_KEY"
else printf "PUBLISHABLE_KEY=a\\nSECRET_KEY=b\\nAPI_URL=c\\n"; fi`,
  );
});
afterEach(async () => {
  vi.unstubAllEnvs();
  for (const child of background.splice(0)) {
    signalGroup(child, "SIGKILL");
    await expect.poll(() => signalGroup(child, 0)).toBe(false);
  }
  rmSync(sandbox, { recursive: true, force: true });
});

const databases = (slots: number[]) => slots.map((slot) => `supabase_db_pareto-${slot}`);
const listLongerThanAPipe = (first: string[]) =>
  `exec awk 'BEGIN { print "${first.join("\\n")}"; for (i = 0; i < 20000; i++) print "another_volume_" i }'`;

describe("dev-start.sh", () => {
  function expectEnvFiles(checkout: string, ports: { api: number; app: number }) {
    const functionsEnv = readFileSync(join(checkout, FUNCTIONS_ENV), "utf8");
    const appEnv = readFileSync(join(checkout, APP_ENV), "utf8");
    const address = `http://localhost:${ports.app}`;
    expect(functionsEnv).toContain(`\nNEXT_PUBLIC_SITE_URL=${address}\n`);
    expect(functionsEnv).toContain(`\nALLOWED_ORIGINS=${address}\n`);
    expect(appEnv).toContain(`\nNEXT_PUBLIC_SITE_URL=${address}\n`);
    expect(appEnv).toContain(`\nNEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:${ports.api}\n`);
    expect(appEnv).toContain("\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=a\n");
    expect(appEnv).toContain("\nSUPABASE_SERVICE_ROLE_KEY=b\n");
  }

  it("starts the main checkout on its own config and keys, with an old git and hosted keys in the shell", () => {
    const realGit = join(git(main, "--exec-path").trim(), "git");
    stub(
      "git",
      `for arg in "$@"; do
  shift
  case "$arg" in --path-format=*) echo "$arg" ;; *) set -- "$@" "$arg" ;; esac
done
exec "${realGit}" "$@"`,
    );
    for (const name of [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
    ]) {
      vi.stubEnv(name, "hosted");
    }
    const own = `next dev on ${FORK.app} with http://127.0.0.1:${FORK.api} a b\n`;
    expect(devStart(main)).toContain(own);
    expect(configOf(main)).toBe(config);
    expectEnvFiles(main, FORK);
  });

  it("moves every address of a worktree to its slot once, and keeps the ones a developer chose", () => {
    const longestId = "a".repeat(38);
    const smtp = '\n[auth.email.smtp]\nhost = "smtp.example.com"\nport = 587\n';
    const configAt = (ports: typeof FORK, id: string) =>
      configWith(checkoutConfig, ports).replace(
        'project_id = "pareto"',
        `project_id = "${id}" # a "name" of ours`,
      ) +
      `${REMOTES}${smtp}\n[new_service]\npop3_port = ${ports.api + 5}\nport = ${ports.api + 7}\n`;
    commitConfig(configAt(FORK, longestId));
    const worktree = addWorktree("worktree");
    const shifted = { api: FORK.api + 20, inspector: FORK.inspector + 20, app: FORK.app + 2 };

    expect(devStart(worktree, 2)).toContain(`next dev on ${shifted.app} `);
    const once = configOf(worktree);
    expect(slotOf(worktree)).toBe(2);
    expect(once.slice(once.indexOf("\n") + 1)).toBe(configAt(shifted, `${longestId}-2`));
    expect(git(worktree, "status", "--porcelain", CONFIG)).toBe("");
    expectEnvFiles(worktree, shifted);

    const chosen =
      "NEXT_PUBLIC_SITE_URL=https://demo.example.com\n" +
      "ALLOWED_ORIGINS=http://localhost:9000,https://demo.example.com\n";
    writeFile(join(worktree, FUNCTIONS_ENV), chosen);
    expect(devStart(worktree)).toContain(`next dev on ${shifted.app} `);
    expect(configOf(worktree)).toBe(once);
    expect(readFileSync(join(worktree, FUNCTIONS_ENV), "utf8")).toContain(chosen);
  });

  it("creates a hook secret that Supabase Auth can decode, whatever the random bytes are", () => {
    stub(
      "openssl",
      `node -e 'console.log(Buffer.alloc(Number(process.argv[1]), 255).toString("base64"))' "$3"`,
    );
    devStart(main);
    const secret = /^SEND_EMAIL_HOOK_SECRET="?v1,whsec_([^"\n]*)/m.exec(
      readFileSync(join(main, FUNCTIONS_ENV), "utf8"),
    )?.[1];
    expect(secret).toBe(Buffer.from(secret ?? "", "base64").toString("base64"));
    expect(Buffer.from(secret ?? "", "base64").length).toBeGreaterThanOrEqual(24);
  });

  it("lets its own database call Edge Functions, and gives the key only through the input", () => {
    const [args, input] = [join(sandbox, "docker-args"), join(sandbox, "docker-input")];
    stub(
      "docker",
      `echo "$*" >> "${args}"
case "$1" in ps) echo supabase_db_pareto ;; exec) cat > "${input}" ;; esac`,
    );
    stub(
      "pnpm",
      `[ "$1" = --filter ] || printf "PUBLISHABLE_KEY=a\\nSECRET_KEY=sb_secret_local\\n"`,
    );
    expect(devStart(main)).not.toContain("sb_secret_local");
    expect(readFileSync(input, "utf8")).toContain(
      "'http://api.supabase.internal:8000', 'project_url'",
    );
    expect(readFileSync(input, "utf8")).toContain("'sb_secret_local', 'secret_key'");
    expect(readFileSync(args, "utf8")).toContain("exec -i supabase_db_pareto ");
    expect(readFileSync(args, "utf8")).not.toContain("sb_secret_local");
  });

  it("starts the app when the Vault refuses, and says what is lost", () => {
    stub(
      "docker",
      `case "$1" in ps) echo supabase_db_pareto ;; exec) echo refused >&2; exit 1 ;; esac`,
    );
    stub(
      "pnpm",
      `if [ "$1" = --filter ]; then echo "next dev on $PORT "
else printf "PUBLISHABLE_KEY=a\\nSECRET_KEY=sb_secret_local\\n"; fi`,
    );
    const { status, stdout, stderr } = spawnSync("bash", ["scripts/dev-start.sh"], options(main));
    expect(status).toBe(0);
    expect(stdout).toContain(`next dev on ${FORK.app} `);
    expect(stderr).toContain("no one gets the notice of a Password Pause");
    expect(stdout + stderr).not.toContain("sb_secret_local");
  });

  it("stops when Supabase does not give its keys", () => {
    stub("pnpm", "");
    expect(() => devStart(main, 0)).toThrow(/Supabase did not give its keys/);
  });

  it("does not restart its own database when it runs at the top of a list longer than a pipe", () => {
    stub("docker", `[ "$1" = ps ] && ${listLongerThanAPipe(["supabase_db_pareto"])}`);
    const calls = join(sandbox, "pnpm-calls");
    stub("pnpm", `echo "$*" >> "${calls}"; printf "PUBLISHABLE_KEY=a\\nSECRET_KEY=b\\n"`);
    expect(devStart(main)).toContain("OK - running");
    expect(readFileSync(calls, "utf8")).not.toMatch(/supabase:start|supabase stop/);
  });

  it("says how to move a worktree, and never the main checkout, when a port is busy", () => {
    const worktree = addWorktree("busy");
    const anotherSlot =
      /SUPABASE_WORKTREE_SLOT=N pnpm dev:start[^]*git checkout supabase\/config\.toml/;
    const portIsBusy = (port: number) =>
      stub("lsof", `case "$*" in *-ti:${port}*) echo 1; exit 0 ;; *cwd*) exit 0 ;; esac; exit 1`);
    portIsBusy(FORK.app + 2);
    expect(() => devStart(worktree, 2)).toThrow(anotherSlot);
    portIsBusy(FORK.app);
    expect(() => devStart(main)).toThrow(/in use by another project(?![^]*SUPABASE_WORKTREE_SLOT)/);
    stub("docker", "");
    stub("sleep", "");
    portIsBusy(FORK.api + 20);
    expect(() => devStart(worktree, 2)).toThrow(anotherSlot);
  });

  it("stops only its own server, never the one that took the port next", () => {
    const signals = join(sandbox, "signals");
    stub("sleep", "");
    stub("kill", `echo "$*" >> "${signals}"`);
    stub(
      "lsof",
      `case "$*" in
  *-ti:${FORK.app}*) if [ -f "${signals}" ]; then echo 222; else echo 111; fi ;;
  *"-p 111 -d cwd"*) echo "n${main}/apps/web" ;;
  *) exit 1 ;;
esac`,
    );
    expect(() => devStart(main)).toThrow(new RegExp(`port ${FORK.app} is still in use`));
    expect(readFileSync(signals, "utf8")).toBe("111\n");
  });
});

describe("the slot that dev-start.sh gives", () => {
  function worktreesWithTheSameFirstSlot(): [string, string] {
    const seen = new Map<number, string>();
    for (let index = 0; ; index += 1) {
      const name = `elsewhere/.claude/worktrees/feature ${index}`;
      const input = `${join(sandbox, name)}\n`;
      const slot = parseInt(execFileSync("cksum", { input, encoding: "utf8" })) % 9;
      const other = seen.get(slot);
      if (other) return [addWorktree(other), addWorktree(name)];
      seen.set(slot, name);
    }
  }

  it("is a different one for two worktrees that start together on the same first slot", async () => {
    const waits = join(sandbox, "one-waits");
    stub("mkdir", `/bin/mkdir "$@" || { touch "${waits}"; exit 1; }`);
    stub("lsof", `${waitUntil(`[ -f "${waits}" ]`)}; exit 1`);
    stub("sleep", waitUntil(`[ ! -d "${join(main, LOCK)}" ]`));
    const worktrees = worktreesWithTheSameFirstSlot();
    const runs = await Promise.all(
      worktrees.map((worktree) => devStartInBackground(worktree).ended),
    );

    const slots = worktrees.map(slotOf);
    expect(new Set(slots).size).toBe(2);
    for (const [index, slot] of slots.entries()) {
      expect(slot).toBeGreaterThan(0);
      expect(configOf(worktrees[index] ?? "")).toContain(`project_id = "pareto-${slot}"`);
      expect(runs[index]?.output).toContain(`next dev on ${FORK.app + slot} `);
    }
    expect(existsSync(join(main, LOCK))).toBe(false);
  });

  it("has no data of a removed worktree and no busy port, seen once Docker is up", () => {
    const started = join(sandbox, "docker-started");
    for (const command of ["open", "sudo", "systemctl"]) stub(command, `touch "${started}"`);
    stub("sleep", "");
    const withData = ALL_SLOTS.filter((slot) => slot !== 5 && slot !== 7);
    stub(
      "docker",
      `[ -f "${started}" ] || exit 1
case "$*" in "volume ls "*) printf '%s\\n' ${databases(withData).join(" ")} ;; esac`,
    );
    stub("lsof", `case "$*" in *-ti:*${FORK.api + 51}*) echo 1 ;; esac; exit 1`);
    const worktree = addWorktree("worktree");
    devStart(worktree);
    expect(slotOf(worktree)).toBe(7);
  });

  it("can have data only when it is forced", () => {
    stub("docker", `[ "$1 $2" = "volume ls" ] && echo ${databases([3]).join("")}`);
    const worktree = addWorktree("back");
    devStart(worktree, 3);
    expect(slotOf(worktree)).toBe(3);
  });

  it("is none when all have data, and it says how to free one and that it deletes the data", () => {
    stub("docker", `[ "$1 $2" = "volume ls" ] && ${listLongerThanAPipe(databases(ALL_SLOTS))}`);
    const worktree = addWorktree("tenth");
    expect(() => devStart(worktree)).toThrow(
      /slots 1-9 are occupied[^]*already removed.*deletes its data.*pnpm supabase stop --no-backup --project-id pareto-N/,
    );
    expect(configOf(worktree)).toBe(config);
  });

  it("is none when it cannot list the volumes, because the slot may be in use", () => {
    stub("docker", `[ "$1 $2" = "volume ls" ] && exit 1`);
    const worktree = addWorktree("unknown-volumes");
    expect(() => devStart(worktree)).toThrow(/Could not list the Docker volumes/);
    expect(configOf(worktree)).toBe(config);
  });

  it("is never the one of a sibling, forced or with its marker copied", () => {
    const [first, second] = [addWorktree("first"), addWorktree("second")];
    writeFile(join(first, CONFIG), configOfSlot(config, 4));
    expect(() => devStart(second, 4)).toThrow(/Slot 4 belongs to .*first/);
    expect(configOf(second)).toBe(config);

    copyFileSync(join(first, CONFIG), join(second, CONFIG));
    for (const forced of [undefined, 4]) {
      expect(() => devStart(second, forced)).toThrow(/git checkout supabase\/config\.toml/);
    }
    expect(existsSync(join(main, LOCK))).toBe(false);
  });

  it("is 0 only in the main checkout, and 1-9 only in a worktree", () => {
    stub("docker", `touch "${join(sandbox, "docker-was-called")}"`);
    const worktree = addWorktree("linked");
    expect(() => devStart(worktree, 0)).toThrow(/Slot 0 belongs to the main checkout.*1-9/);
    expect(configOf(worktree)).toBe(config);
    expect(() => devStart(main, 2)).toThrow(/slot 2.*linked worktree/i);
    expect(configOf(main)).toBe(config);
    expect(existsSync(join(sandbox, "docker-was-called"))).toBe(false);

    writeFile(join(main, CONFIG), configOfSlot(config, 2));
    expect(() => devStart(main)).toThrow(/git checkout supabase\/config\.toml/);
  });

  it("needs the config of that slot, or it says how to return to it", () => {
    const worktree = addWorktree("restored");
    const broken = configOfSlot(config, 2).replace('"pareto-2"', '"pareto"');
    writeFile(join(worktree, CONFIG), broken);
    expect(() => devStart(worktree, 2)).toThrow(/is not the one of slot 2/);
    expect(() => devStart(worktree, 5)).toThrow(/SUPABASE_WORKTREE_SLOT=5 pnpm dev:start/);
    expect(configOf(worktree)).toBe(broken);
  });

  it("is none for a project_id that Supabase would cut, before anything starts", () => {
    const tooLong = config.replace('"pareto"', `"${"a".repeat(39)}"`);
    commitConfig(tooLong);
    stub("docker", `touch "${join(sandbox, "docker-was-called")}"`);
    const worktree = addWorktree("long-name");
    for (const forced of [undefined, 2]) {
      expect(() => devStart(worktree, forced)).toThrow(/project_id .*39 characters.*38/);
    }
    expect(configOf(worktree)).toBe(tooLong);
    expect(existsSync(join(worktree, FUNCTIONS_ENV))).toBe(false);
    expect(existsSync(join(sandbox, "docker-was-called"))).toBe(false);
  });
});

describe("the lock of dev-start.sh", () => {
  it("names the folder to delete when a killed run left it", () => {
    stub("sleep", "");
    mkdirSync(join(main, LOCK));
    expect(() => devStart(main)).toThrow(join(main, LOCK));
    expect(existsSync(join(main, LOCK))).toBe(true);
  });

  it.each([true, false])(
    "is removed on an interrupted mkdir only when it is its own (already held: %s)",
    async (held) => {
      const lock = join(main, LOCK);
      if (held) mkdirSync(lock);
      stub("mkdir", `/bin/mkdir "$@"; status=$?; kill -TERM "$PPID" "$$"; exit "$status"`);
      expect((await devStartInBackground(main).ended).code).toBe(143);
      expect(existsSync(lock)).toBe(held);
    },
  );

  it("is removed when the child is interrupted before running rmdir", async () => {
    stub(
      "rmdir",
      `if [ ! -f "$1.interrupted" ]; then
  touch "$1.interrupted"
  kill -TERM "$PPID"
  exit 143
fi
exec /bin/rmdir "$@"`,
    );
    expect((await devStartInBackground(main).ended).code).toBe(143);
    expect(existsSync(join(main, LOCK))).toBe(false);
  });

  it("stays when the next owner took it while the release was interrupted", async () => {
    stub(
      "rmdir",
      `/bin/rmdir "$@" || exit 1
if [ ! -f "$1.released" ]; then
  touch "$1.released"
  /bin/mkdir "$1"
  kill -TERM "$PPID" "$$"
fi`,
    );
    expect((await devStartInBackground(main).ended).code).toBe(143);
    expect(existsSync(join(main, LOCK))).toBe(true);
  });

  it("is removed when the run is stopped while it chooses a slot", async () => {
    const [choosing, stopped] = [join(sandbox, "choosing"), join(sandbox, "stopped")];
    stub("lsof", `touch "${choosing}"; ${waitUntil(`[ -f "${stopped}" ]`)}; exit 1`);
    const run = devStartInBackground(addWorktree("worktree"));
    await expect.poll(() => existsSync(choosing), { timeout: 5_000 }).toBe(true);
    expect(existsSync(join(main, LOCK))).toBe(true);
    run.child.kill("SIGTERM");
    writeFileSync(stopped, "");
    expect((await run.ended).code).toBe(143);
    expect(existsSync(join(main, LOCK))).toBe(false);
  });

  it("is not needed outside git", () => {
    stub("git", "exit 128");
    expect(devStart(main)).toContain(`next dev on ${FORK.app} `);
  });
});
