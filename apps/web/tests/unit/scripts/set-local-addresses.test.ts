// @vitest-environment node
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { REPO_ROOT } from "../../utils/checkout-addresses";
import { setLocalAddresses } from "../../utils/set-local-addresses";

const CONFIG = "supabase/config.toml";
const SCRIPT = "scripts/local-ports.sh";

vi.setConfig({ testTimeout: 30_000 });

let sandbox: string;
let clone: string;
let worktree: string;

beforeAll(() => {
  sandbox = mkdtempSync(join(tmpdir(), "set-local-addresses-"));
  clone = join(sandbox, "clone");
  worktree = join(sandbox, "worktree");
  for (const file of [CONFIG, SCRIPT]) cpSync(join(REPO_ROOT, file), join(clone, file));
  const config = readFileSync(join(clone, CONFIG), "utf8").replace(/^# WORKTREE_SLOT=.*\n/, "");
  writeFileSync(join(clone, CONFIG), config);
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
      cwd: clone,
      stdio: "pipe",
    });
  git("init", "-q");
  git("add", ".");
  git("commit", "-q", "-m", "config");
  git("worktree", "add", "-q", "--detach", worktree);
});
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock("../../utils/set-local-addresses");
});

it("takes the addresses from supabase/config.toml and keeps the ones already set", () => {
  const config = readFileSync(join(clone, CONFIG), "utf8");
  const apiPort = /^\[api\]\n[^[]*?^port = (\d+)/m.exec(config)?.[1];
  const mailpitPort = /^\[local_smtp\]\n[^[]*?^port = (\d+)/m.exec(config)?.[1];
  const env: Record<string, string> = { APP_URL: "https://preview.example.com" };

  setLocalAddresses(env, clone);

  expect(env).toMatchObject({
    APP_URL: "https://preview.example.com",
    SUPABASE_URL: `http://127.0.0.1:${apiPort}`,
    MAILPIT_URL: `http://127.0.0.1:${mailpitPort}`,
  });
});

const SUITES = ["E2E", "SUPABASE_INTEGRATION", "SSR_SMOKE"];

it.each(SUITES)("vitest.config.ts gives the addresses to the suite behind %s", async (flag) => {
  for (const suite of SUITES) vi.stubEnv(suite, suite === flag ? "1" : "");
  const mocked = vi.fn();
  vi.doMock("../../utils/set-local-addresses", () => ({ setLocalAddresses: mocked }));
  vi.resetModules();
  await import("../../../vitest.config");
  expect(mocked).toHaveBeenCalledOnce();
});

const ownAddresses = () => {
  const env: Record<string, string> = {};
  setLocalAddresses(env, clone);
  return env;
};

describe.each(["E2E", "SUPABASE_INTEGRATION"])("with %s on", (flag) => {
  it.each(["SUPABASE_URL", "MAILPIT_URL"])("refuses the %s of another project", (name) => {
    const own = ownAddresses()[name];
    for (const other of ["https://other.supabase.co", "http://127.0.0.1:1", `${own}@other.com`]) {
      const refusal = () => setLocalAddresses({ [flag]: "1", [name]: other }, clone);
      expect(refusal).toThrow(`${name} is ${other}`);
      expect(refusal).toThrow(`this checkout uses ${own}`);
    }
  });

  it("accepts its own addresses, written with localhost too, and an app elsewhere", () => {
    const own = ownAddresses();
    const env = {
      [flag]: "1",
      SUPABASE_URL: `${own.SUPABASE_URL}`,
      MAILPIT_URL: `${own.MAILPIT_URL}/`.replace("127.0.0.1", "localhost"),
      APP_URL: "https://preview.example.com",
    };
    const before = { ...env };
    setLocalAddresses(env, clone);
    expect(env).toMatchObject(before);
  });

  it("refuses a linked worktree on the ports of the main checkout, until it has a slot", () => {
    const refusal = () => setLocalAddresses({ [flag]: "1" }, worktree);
    expect(refusal).toThrow(/database of the main checkout.*pnpm dev:start/);

    const config = readFileSync(join(worktree, CONFIG), "utf8");
    writeFileSync(join(worktree, CONFIG), `# WORKTREE_SLOT=2 (managed)\n${config}`);
    expect(refusal).not.toThrow();
    writeFileSync(join(worktree, CONFIG), config);
  });
});

it("lets the page title check run in a worktree without a slot", () => {
  expect(() => setLocalAddresses({ SSR_SMOKE: "1" }, worktree)).not.toThrow();
});

it("lets the page title check run with another project's address, it does not use Supabase", () => {
  const env = { SSR_SMOKE: "1", SUPABASE_URL: "https://other.supabase.co" };
  expect(() => setLocalAddresses(env, clone)).not.toThrow();
});
