// @vitest-environment node
import { execFile, execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configWith,
  envExampleWith,
  readCheckout,
  REMOTES,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";

vi.setConfig({ testTimeout: 30_000 });

const CONFIG = "supabase/config.toml";
const FUNCTIONS_ENV = "supabase/functions/.env";
const APP_ENV = "apps/web/.env.local";

const MARKER = "# WORKTREE_SLOT=2 (managed by scripts/dev-start.sh, do NOT commit)";

const checkoutConfig = readCheckout(CONFIG);
const FORK = { api: 54341, inspector: 8103, app: 3002 };

let sandbox: string;
let project: string;

const read = (file: string) => readFileSync(join(project, file), "utf8");
const write = (file: string, content: string) => {
  mkdirSync(dirname(join(sandbox, file)), { recursive: true });
  writeFileSync(join(sandbox, file), content);
};

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.test", ...args], {
    cwd: project,
    stdio: "pipe",
  });

function setup(config: string, folder = "project") {
  project = join(sandbox, folder);
  write(`${folder}/${CONFIG}`, config);
  for (const file of ["supabase/functions/.env.example", "apps/web/.env.example"]) {
    write(`${folder}/${file}`, envExampleWith(readCheckout(file), TEMPLATE_PORTS));
  }
  for (const file of ["scripts/dev-start.sh", "scripts/local-ports.sh"]) {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    copyFileSync(join(REPO_ROOT, file), join(project, file));
  }
  git("init", "-q");
  git("add", ".");
  git("commit", "-q", "-m", "config");
}

function setupWorktree(config: string) {
  setup(config, "main");
  project = addWorktree("project");
}

function devStartOptions(slot?: number, cwd = project) {
  const { DEV_PORT: _devPort, SUPABASE_WORKTREE_SLOT: _slot, ...parentEnv } = process.env;
  return {
    cwd,
    env: {
      ...parentEnv,
      PATH: `${join(sandbox, "bin")}:${process.env.PATH}`,
      GIT_CEILING_DIRECTORIES: sandbox,
      ...(slot === undefined ? {} : { SUPABASE_WORKTREE_SLOT: String(slot) }),
    },
    encoding: "utf8" as const,
  };
}

function devStart(slot?: number, cwd = project): string {
  return execFileSync("bash", ["scripts/dev-start.sh"], {
    ...devStartOptions(slot, cwd),
    stdio: "pipe",
  });
}

const devStartInBackground = (slot?: number, cwd = project) =>
  promisify(execFile)("bash", ["scripts/dev-start.sh"], devStartOptions(slot, cwd));

function stub(command: string, body: string) {
  write(`bin/${command}`, `#!/bin/sh\n${body}\nexit 0\n`);
  chmodSync(join(sandbox, "bin", command), 0o755);
}

const addWorktree = (path: string, ...flags: string[]) => {
  git("worktree", "add", "-q", "--detach", ...flags, join(sandbox, path));
  return join(sandbox, path);
};

const slotOf = (checkout: string) =>
  Number(/^# WORKTREE_SLOT=(\d) /.exec(readFileSync(join(checkout, CONFIG), "utf8"))?.[1]);

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "dev-start-"));
  const stubs = {
    curl: "echo 401",
    docker:
      '[ "$1" = ps ] && sed -nE \'s/^project_id = "([^"]*)".*/supabase_db_\\1/p\' supabase/config.toml',
    lsof: "exit 1",
    pnpm: 'if [ "$1" = --filter ]; then echo "next dev on $PORT"; else printf "PUBLISHABLE_KEY=a\\nSECRET_KEY=b\\nAPI_URL=c\\n"; fi',
  };
  for (const [command, body] of Object.entries(stubs)) stub(command, body);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(sandbox, { recursive: true, force: true });
});

describe("dev-start.sh", () => {
  describe.each([
    ["the template", TEMPLATE_PORTS],
    ["a fork", FORK],
  ])("in %s", (_name, base) => {
    it("moves every port of a worktree, the email hook and the app address included", () => {
      setupWorktree(configWith(checkoutConfig, base) + REMOTES);
      const output = devStart(2);

      const shifted = { api: base.api + 20, inspector: base.inspector + 20, app: base.app + 2 };
      const expected = configWith(checkoutConfig, shifted, "pareto-2") + REMOTES;
      const [marker, ...config] = read(CONFIG).split("\n");
      expect(marker).toContain("WORKTREE_SLOT=2");
      expect(config.join("\n")).toBe(expected);
      expect(output).toContain(`next dev on ${shifted.app}`);
    });

    it("leaves the config of the main checkout alone", () => {
      setup(configWith(checkoutConfig, base));
      const before = read(CONFIG);
      expect(devStart(0)).toContain(`next dev on ${base.app}`);
      expect(read(CONFIG)).toBe(before);
    });

    it.each([0, 2])("gives the env files the app address in slot %i", (slot) => {
      (slot === 0 ? setup : setupWorktree)(configWith(checkoutConfig, base));
      devStart(slot);
      const address = `http://localhost:${base.app + slot}`;
      expect(read(FUNCTIONS_ENV)).toContain(`\nNEXT_PUBLIC_SITE_URL=${address}\n`);
      expect(read(FUNCTIONS_ENV)).toContain(`\nALLOWED_ORIGINS=${address}\n`);
      expect(read(FUNCTIONS_ENV)).toContain(
        `\nLOCAL_API_URL=http://127.0.0.1:${base.api + slot * 10}\n`,
      );
      expect(read(APP_ENV)).toContain(`\nNEXT_PUBLIC_SITE_URL=${address}\n`);
      expect(read(APP_ENV)).toContain(
        `\nNEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:${base.api + slot * 10}\n`,
      );
      expect(read(APP_ENV)).toContain("\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=a\n");
      expect(read(APP_ENV)).toContain("\nSUPABASE_SERVICE_ROLE_KEY=b\n");
    });
  });

  describe("in any project", () => {
    it("stops when Supabase does not give its keys", () => {
      setup(configWith(checkoutConfig, FORK));
      stub("pnpm", "");
      expect(() => devStart(0)).toThrow(/Supabase did not give its keys/);
    });

    it("starts Next with the local Supabase, whatever the shell exports", () => {
      setup(configWith(checkoutConfig, FORK));
      const names = [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
      ];
      for (const name of names) vi.stubEnv(name, "hosted");
      stub(
        "pnpm",
        `if [ "$1" = --filter ]; then echo "next: ${names.map((name) => `$${name}`).join(" ")}"
else printf "PUBLISHABLE_KEY=a\\nSECRET_KEY=b\\n"; fi`,
      );
      expect(devStart()).toContain(`next: http://127.0.0.1:${FORK.api} a b\n`);
    });

    it("gives the slot to a project_id with a comment after it", () => {
      const commented = (id: string) => `project_id = "${id}" # a "name" of ours`;
      setupWorktree(
        configWith(checkoutConfig, FORK).replace('project_id = "pareto"', commented("pareto")),
      );
      devStart(2);
      expect(read(CONFIG)).toContain(`\n${commented("pareto-2")}\n`);
    });

    it("does not move the config twice", () => {
      setupWorktree(configWith(checkoutConfig, FORK));
      devStart(2);
      const once = read(CONFIG);
      devStart(2);
      expect(read(CONFIG)).toBe(once);
    });

    it("keeps the addresses a developer chose", () => {
      setupWorktree(configWith(checkoutConfig, FORK));
      const chosen =
        "NEXT_PUBLIC_SITE_URL=https://demo.example.com\n" +
        "ALLOWED_ORIGINS=http://localhost:9000,https://demo.example.com\n";
      write(`project/${FUNCTIONS_ENV}`, chosen);
      devStart(2);
      expect(read(FUNCTIONS_ENV)).toContain(chosen);
    });

    it("sets the function env API address, and keeps the one a developer chose", () => {
      setupWorktree(configWith(checkoutConfig, FORK));
      const phone = "LOCAL_API_URL=http://192.168.1.20:54321\n";
      write(`project/${FUNCTIONS_ENV}`, phone);
      devStart(2);
      expect(read(FUNCTIONS_ENV).match(/^LOCAL_API_URL=.*\n/gm)).toEqual([phone]);

      write(`project/${FUNCTIONS_ENV}`, "LOCAL_API_URL=http://localhost:54321\n");
      devStart(2);
      expect(read(FUNCTIONS_ENV)).toContain(`LOCAL_API_URL=http://localhost:${FORK.api + 20}\n`);
    });

    it("moves any other Supabase port, and keeps the port of an external mail server", () => {
      const smtp = '\n[auth.email.smtp]\nhost = "smtp.example.com"\nport = 587\n';
      const extra = (offset: number) =>
        `\n[new_service]\npop3_port = ${FORK.api + 5 + offset}\nport = ${FORK.api + 7 + offset}\n`;
      setupWorktree(configWith(checkoutConfig, FORK) + smtp + extra(0));
      devStart(2);
      expect(read(CONFIG)).toContain(smtp + extra(20));
    });

    it.each([
      ["left the email hook behind", TEMPLATE_PORTS, "port = 54321", "port = 54341"],
      [
        "did not move the ports of a fork",
        FORK,
        'project_id = "pareto"',
        'project_id = "pareto-2"',
      ],
    ])("stops on a worktree config where the old script %s", (_what, ports, before, after) => {
      setupWorktree(configWith(checkoutConfig, ports));
      const marked = `${MARKER}\n${read(CONFIG)}`.replace(before, after);
      write(`project/${CONFIG}`, marked);
      expect(() => devStart(2)).toThrow(/git checkout supabase\/config\.toml/);
      expect(read(CONFIG)).toBe(marked);
    });
  });

  describe("in a linked worktree, without SUPABASE_WORKTREE_SLOT", () => {
    it("gives it its own slot wherever it lives, and none to the main checkout", () => {
      setup(configWith(checkoutConfig, FORK));
      const worktree = addWorktree("elsewhere/.claude/worktrees/my-feature");
      const output = devStart(undefined, worktree);

      const config = readFileSync(join(worktree, CONFIG), "utf8");
      const slot = Number(/^# WORKTREE_SLOT=([1-9]) /.exec(config)?.[1]);
      expect(slot).toBeGreaterThan(0);
      expect(config).toContain(`project_id = "pareto-${slot}"`);
      expect(output).toContain(`next dev on ${FORK.app + slot}`);

      expect(devStart()).toContain(`next dev on ${FORK.app}\n`);
      expect(read(CONFIG)).toBe(configWith(checkoutConfig, FORK));
    });

    it("skips the slots that other worktrees took", () => {
      setup(configWith(checkoutConfig, FORK));
      for (const taken of [1, 2, 3, 4, 5, 6, 8, 9]) {
        addWorktree(`other ${taken}`, "--no-checkout");
        write(`other ${taken}/${CONFIG}`, `# WORKTREE_SLOT=${taken} (managed)\n`);
      }
      const worktree = addWorktree("mine");
      devStart(undefined, worktree);
      expect(readFileSync(join(worktree, CONFIG), "utf8")).toMatch(/^# WORKTREE_SLOT=7 /);
    });
  });
});

describe("dev-start.sh when several checkouts start", () => {
  const LOCK = ".git/dev-start-slot.lock";
  const config = configWith(checkoutConfig, FORK);

  function worktreesWithTheSameFirstSlot(): [string, string] {
    const seen = new Map<number, string>();
    for (let index = 0; ; index += 1) {
      const name = `worktree-${index}`;
      const input = `${join(realpathSync(sandbox), name)}\n`;
      const slot = parseInt(execFileSync("cksum", { input, encoding: "utf8" })) % 9;
      const other = seen.get(slot);
      if (other) return [addWorktree(other), addWorktree(name)];
      seen.set(slot, name);
    }
  }

  it("gives different slots to two worktrees that start together on the same first slot", async () => {
    setup(config);
    stub("lsof", "sleep 0.05; exit 1");
    const [first, second] = worktreesWithTheSameFirstSlot();
    await Promise.all([
      devStartInBackground(undefined, first),
      devStartInBackground(undefined, second),
    ]);
    expect(slotOf(first)).toBeGreaterThan(0);
    expect(slotOf(second)).toBeGreaterThan(0);
    expect(slotOf(first)).not.toBe(slotOf(second));
    expect(existsSync(join(project, LOCK))).toBe(false);
  });

  it.each([undefined, 4])(
    "stops on a slot marker that a sibling also has (forced: %s)",
    (forced) => {
      setup(config);
      const [first, second] = [addWorktree("first"), addWorktree("second")];
      devStart(4, first);
      copyFileSync(join(first, CONFIG), join(second, CONFIG));
      expect(() => devStart(forced, second)).toThrow(/git checkout supabase\/config\.toml/);
      expect(existsSync(join(project, LOCK))).toBe(false);
    },
  );

  it("refuses to force a slot that a sibling has", () => {
    setup(config);
    const [first, second] = [addWorktree("first"), addWorktree("second")];
    devStart(4, first);
    expect(() => devStart(4, second)).toThrow(/Slot 4 belongs to .*first/);
    expect(readFileSync(join(second, CONFIG), "utf8")).toBe(config);
  });

  it("refuses to force slot 0, the one of the main checkout, in a linked worktree", () => {
    setup(config);
    stub("docker", `touch "${join(sandbox, "docker-was-called")}"`);
    const worktree = addWorktree("linked");
    expect(() => devStart(0, worktree)).toThrow(/Slot 0 belongs to the main checkout.*1-9/);
    expect(readFileSync(join(worktree, CONFIG), "utf8")).toBe(config);
    expect(existsSync(join(sandbox, "docker-was-called"))).toBe(false);
    expect(existsSync(join(project, LOCK))).toBe(false);
  });

  it("refuses any other slot in the main checkout, where it would hide the config from git", () => {
    setup(config);
    expect(() => devStart(2)).toThrow(/slot 2.*linked worktree/i);
    expect(read(CONFIG)).toBe(config);

    write(`project/${CONFIG}`, `${MARKER}\n${config}`);
    expect(() => devStart()).toThrow(/git checkout supabase\/config\.toml/);
  });

  it("skips a slot that kept the data of a removed worktree, and takes it only when forced", () => {
    setup(config);
    const [removed, worktree] = worktreesWithTheSameFirstSlot();
    devStart(undefined, removed);
    const slot = slotOf(removed);
    git("worktree", "remove", "--force", removed);
    stub("docker", `[ "$1 $2" = "volume ls" ] && echo supabase_db_pareto-${slot}`);

    devStart(undefined, worktree);
    expect(slotOf(worktree)).toBeGreaterThan(0);
    expect(slotOf(worktree)).not.toBe(slot);

    const back = addWorktree("back");
    devStart(slot, back);
    expect(slotOf(back)).toBe(slot);
  });

  it("starts Docker before it chooses a slot, so it sees the databases that come up with it", () => {
    setup(config);
    const [removed, worktree] = worktreesWithTheSameFirstSlot();
    devStart(undefined, removed);
    const slot = slotOf(removed);
    git("worktree", "remove", "--force", removed);
    const started = join(sandbox, "docker-started");
    for (const command of ["open", "sudo", "systemctl"]) stub(command, `touch "${started}"`);
    stub("sleep", "");
    stub(
      "docker",
      `[ -f "${started}" ] || exit 1
case "$*" in "volume ls "*) echo supabase_db_pareto-${slot} ;; esac`,
    );

    devStart(undefined, worktree);
    expect(slotOf(worktree)).toBeGreaterThan(0);
    expect(slotOf(worktree)).not.toBe(slot);
  });

  it("says how to free a slot, and that it deletes data, when removed worktrees left all taken", () => {
    setup(config);
    const names = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) => `supabase_db_pareto-${slot}`);
    stub("docker", `[ "$1 $2" = "volume ls" ] && printf '%s\\n' ${names.join(" ")}`);
    expect(() => devStart(undefined, addWorktree("tenth"))).toThrow(
      /already removed.*deletes its data.*pnpm supabase stop --no-backup --project-id pareto-N/,
    );
  });

  const listLongerThanAPipe = (first: string[]) =>
    `exec awk 'BEGIN { print "${first.join("\\n")}"; for (i = 0; i < 20000; i++) print "another_volume_" i }'`;

  it("sees a taken slot at the top of a long list of volumes", () => {
    setup(config);
    const names = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) => `supabase_db_pareto-${slot}`);
    stub("docker", `[ "$1 $2" = "volume ls" ] && ${listLongerThanAPipe(names)}`);
    const worktree = addWorktree("tenth");
    expect(() => devStart(undefined, worktree)).toThrow(/slots 1-9 are occupied/);
    expect(readFileSync(join(worktree, CONFIG), "utf8")).toBe(config);
  });

  it("does not restart its own database when it runs at the top of a long list", () => {
    setup(config);
    stub("docker", `[ "$1" = ps ] && ${listLongerThanAPipe(["supabase_db_pareto"])}`);
    const calls = join(sandbox, "pnpm-calls");
    stub("pnpm", `echo "$*" >> "${calls}"; printf "PUBLISHABLE_KEY=a\\nSECRET_KEY=b\\n"`);
    expect(devStart()).toContain("OK - running");
    expect(readFileSync(calls, "utf8")).not.toMatch(/supabase:start|supabase stop/);
  });

  const withProjectId = (id: string) => config.replace(/^project_id = .*/m, `project_id = "${id}"`);

  it.each([undefined, 2])(
    "refuses a project_id that Supabase would cut, before it starts anything (forced: %s)",
    (forced) => {
      setup(withProjectId("a".repeat(39)));
      stub("docker", `touch "${join(sandbox, "docker-was-called")}"`);
      const worktree = addWorktree("long-name");
      expect(() => devStart(forced, worktree)).toThrow(/project_id .*39 characters.*38/);
      expect(readFileSync(join(worktree, CONFIG), "utf8")).toBe(withProjectId("a".repeat(39)));
      expect(existsSync(join(worktree, FUNCTIONS_ENV))).toBe(false);
      expect(existsSync(join(sandbox, "docker-was-called"))).toBe(false);
    },
  );

  it.each(["my app", "_shop", "caf\u00e9"])(
    "refuses the project_id %s, that Supabase would rename",
    (id) => {
      setup(withProjectId(id));
      expect(() => devStart(undefined, addWorktree("renamed"))).toThrow(/letters, digits/);
    },
  );

  it("stops when it cannot list the volumes, instead of taking a slot that may be in use", () => {
    setup(config);
    stub("docker", `[ "$1 $2" = "volume ls" ] && exit 1`);
    const worktree = addWorktree("unknown-volumes");
    expect(() => devStart(undefined, worktree)).toThrow(/Could not list the Docker volumes/);
    expect(readFileSync(join(worktree, CONFIG), "utf8")).toBe(config);
  });

  it("accepts a project_id of 38 characters, also once it carries the slot", () => {
    setup(withProjectId("a".repeat(38)));
    const worktree = addWorktree("longest-name");
    devStart(2, worktree);
    expect(devStart(undefined, worktree)).toContain(`next dev on ${FORK.app + 2}`);
    expect(readFileSync(join(worktree, CONFIG), "utf8")).toContain(`"${"a".repeat(38)}-2"`);
  });

  it("says how to return to the same slot when the config has to be restored", () => {
    setup(config);
    const worktree = addWorktree("restored");
    devStart(3, worktree);
    expect(() => devStart(5, worktree)).toThrow(/SUPABASE_WORKTREE_SLOT=5 pnpm dev:start/);
  });

  it("says how to move a worktree, and never the main checkout, when a port is busy", () => {
    setup(config);
    const worktree = addWorktree("busy");
    const anotherSlot =
      /SUPABASE_WORKTREE_SLOT=N pnpm dev:start[^]*git checkout supabase\/config\.toml/;
    const portIsBusy = (port: number) =>
      stub("lsof", `case "$*" in *-ti:${port}*) echo 1; exit 0 ;; *cwd*) exit 0 ;; esac; exit 1`);
    portIsBusy(FORK.app + 2);
    expect(() => devStart(2, worktree)).toThrow(anotherSlot);
    portIsBusy(FORK.app);
    expect(() => devStart()).toThrow(/in use by another project(?![^]*SUPABASE_WORKTREE_SLOT)/);
    stub("docker", "");
    portIsBusy(FORK.api + 20);
    expect(() => devStart(2, worktree)).toThrow(anotherSlot);
  });

  it("stops only its own server, never the one that took the port next", () => {
    setup(config);
    const signals = join(sandbox, "signals");
    stub("sleep", "");
    stub("kill", `echo "$*" >> "${signals}"`);
    stub(
      "lsof",
      `case "$*" in
  *-ti:${FORK.app}*) if [ -f "${signals}" ]; then echo 222; else echo 111; fi ;;
  *"-p 111 -d cwd"*) echo "n${realpathSync(project)}/apps/web" ;;
  *) exit 1 ;;
esac`,
    );
    expect(() => devStart()).toThrow(new RegExp(`port ${FORK.app} is still in use`));
    expect(readFileSync(signals, "utf8")).toBe("111\n");
  });

  it("names the folder to delete when a killed run left the lock", () => {
    setup(config);
    stub("sleep", "");
    mkdirSync(join(project, LOCK));
    expect(() => devStart()).toThrow(join(realpathSync(project), LOCK));
    expect(existsSync(join(project, LOCK))).toBe(true);
  });

  it.each([true, false])(
    "when interrupted during mkdir, only removes its own lock (already held: %s)",
    async (held) => {
      setup(config);
      const lock = join(project, LOCK);
      if (held) mkdirSync(lock);
      stub("mkdir", `/bin/mkdir "$@"; status=$?; kill -TERM "$PPID" "$$"; exit "$status"`);
      await expect(devStartInBackground()).rejects.toMatchObject({ code: 143 });
      expect(existsSync(lock)).toBe(held);
    },
  );

  it("finishes release when the child is interrupted before running rmdir", async () => {
    setup(config);
    stub(
      "rmdir",
      `if [ ! -f "$1.interrupted" ]; then
  touch "$1.interrupted"
  kill -TERM "$PPID"
  exit 143
fi
exec /bin/rmdir "$@"`,
    );
    await expect(devStartInBackground()).rejects.toMatchObject({ code: 143 });
    expect(existsSync(join(project, LOCK))).toBe(false);
  });

  it("keeps the next owner's lock when interrupted during release", async () => {
    setup(config);
    stub(
      "rmdir",
      `/bin/rmdir "$@" || exit 1
if [ ! -f "$1.released" ]; then
  touch "$1.released"
  /bin/mkdir "$1"
  kill -TERM "$PPID" "$$"
fi`,
    );
    await expect(devStartInBackground()).rejects.toMatchObject({ code: 143 });
    expect(existsSync(join(project, LOCK))).toBe(true);
  });

  it("releases the lock when it is stopped while it chooses a slot", async () => {
    setup(config);
    stub("lsof", "sleep 0.05; exit 1");
    const run = devStartInBackground(undefined, addWorktree("stopped"));
    const stopped = expect(run).rejects.toThrow();
    await expect.poll(() => existsSync(join(project, LOCK)), { timeout: 5_000 }).toBe(true);
    run.child.kill("SIGTERM");
    await stopped;
    expect(existsSync(join(project, LOCK))).toBe(false);
  });

  it("needs no lock outside git", () => {
    setup(config);
    stub("git", "exit 128");
    expect(devStart()).toContain(`next dev on ${FORK.app}\n`);
  });

  it("keeps the main checkout on slot 0 with a git that has no --path-format", () => {
    setup(config);
    const realGit = join(String(git("--exec-path")).trim(), "git");
    stub(
      "git",
      `for arg in "$@"; do
  shift
  case "$arg" in --path-format=*) echo "$arg" ;; *) set -- "$@" "$arg" ;; esac
done
exec "${realGit}" "$@"`,
    );
    expect(devStart()).toContain(`next dev on ${FORK.app}\n`);
    expect(read(CONFIG)).toBe(config);
  });
});
