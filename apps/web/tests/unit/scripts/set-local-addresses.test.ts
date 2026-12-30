// @vitest-environment node
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  configOfSlot,
  configWith,
  readCheckout,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";
import { commitAll, fakeCommand, git, pathWith, writeFile } from "../../utils/script-sandbox";
import { setLocalAddresses } from "../../utils/set-local-addresses";

const CONFIG = "supabase/config.toml";
const COPIED = ["scripts/local-ports.sh", "scripts/supabase.sh", ".github/workflows/web-ci.yml"];

vi.setConfig({ testTimeout: 30_000 });

let sandbox: string;
let clone: string;
let worktree: string;

beforeAll(() => {
  sandbox = mkdtempSync(join(tmpdir(), "set-local-addresses-"));
  clone = join(sandbox, "clone");
  worktree = join(sandbox, "worktree");
  for (const file of COPIED) cpSync(join(REPO_ROOT, file), join(clone, file));
  writeFile(join(clone, CONFIG), configWith(readCheckout(CONFIG), TEMPLATE_PORTS));
  commitAll(clone);
  git(clone, "worktree", "add", "-q", "--detach", worktree);
});
const answerOfSupabase = (script: string) => fakeCommand(join(sandbox, "bin"), "npx", script);
beforeEach(() => {
  answerOfSupabase(`printf 'PUBLISHABLE_KEY="public"\\nSECRET_KEY="secret"\\n'`);
  vi.stubEnv("PATH", pathWith(join(sandbox, "bin")));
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

const SUITES = ["E2E", "SUPABASE_INTEGRATION"];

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

const messageOf = (start: () => void) => {
  try {
    start();
  } catch (error) {
    return String(error);
  }
  return "no error";
};

it.each(SUITES)("with only %s on, refuses the addresses of another project", (flag) => {
  const own = ownAddresses();
  for (const name of ["SUPABASE_URL", "MAILPIT_URL"]) {
    for (const other of ["https://other.supabase.co", "http://127.0.0.1:1", `${own[name]}@o.com`]) {
      expect(messageOf(() => setLocalAddresses({ [flag]: "1", [name]: other }, clone))).toContain(
        `${name} is ${other} in this shell, but this checkout uses ${own[name]}.`,
      );
    }
  }
  const start = () => setLocalAddresses({ [flag]: "1", APP_URL: "https://other.app" }, clone);
  if (flag === "E2E") expect(start).toThrow("APP_URL is https://other.app");
  else expect(start).not.toThrow();
});

describe("a suite that writes", () => {
  const flag = "E2E";

  const keys = { SUPABASE_PUBLISHABLE_KEY: "public", SUPABASE_SERVICE_ROLE_KEY: "secret" };

  it("takes the keys of its own running Supabase, and accepts the same ones", () => {
    const env = { [flag]: "1" };
    setLocalAddresses(env, clone);
    expect(env).toMatchObject(keys);
    expect(() => setLocalAddresses(env, clone)).not.toThrow();
  });

  it("gives Supabase the secret of the email hook, without which it shows no keys", () => {
    const file = join(clone, "supabase/functions/.env");
    writeFile(
      file,
      'SEND_EMAIL_HOOK_SECRET="from the file"\nRESEND_FROM_EMAIL=E2E <noreply@example.test>\n',
    );
    answerOfSupabase(
      `[ "$SEND_EMAIL_HOOK_SECRET" = "from the file" ] && printf 'PUBLISHABLE_KEY="public"\\nSECRET_KEY="secret"\\n'`,
    );
    const env = { [flag]: "1" };
    setLocalAddresses(env, clone);
    rmSync(file);
    expect(env).toMatchObject(keys);
  });

  it.each(Object.keys(keys))("refuses the %s of another project, and shows no key", (name) => {
    const env = { [flag]: "1", ...keys, [name]: "hosted" };
    const message = messageOf(() => setLocalAddresses(env, clone));
    expect(message).toContain(`unset ${name}`);
    expect(message).not.toMatch(/hosted|public|secret/);
  });

  it("asks Supabase even when the shell has both keys and CI, except in GitHub Actions", () => {
    answerOfSupabase("exit 1");
    const start = (runner: string) => () =>
      setLocalAddresses({ [flag]: "1", ...keys, [runner]: "true" }, clone);
    expect(start("CI")).toThrow(/pnpm dev:start/);
    expect(start("GITHUB_ACTIONS")).not.toThrow();
  });

  it.each(["exit 1", "echo 'SECRET_KEY=\"secret\"'"])(
    "says how to start Supabase, and shows no key, when it answers: %s",
    (script) => {
      answerOfSupabase(script);
      const message = messageOf(() => setLocalAddresses({ [flag]: "1" }, clone));
      expect(message).toMatch(/pnpm dev:start/);
      expect(message).not.toMatch(/secret/);
    },
  );

  it("accepts its own addresses, written with localhost too", () => {
    const own = ownAddresses();
    const env = {
      [flag]: "1",
      SUPABASE_URL: `${own.SUPABASE_URL}`,
      MAILPIT_URL: `${own.MAILPIT_URL}/`.replace("127.0.0.1", "localhost"),
      APP_URL: `${own.APP_URL}`.replace("localhost", "127.0.0.1"),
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
    expect(refusal).toThrow(/is not the one of slot 2/);
    writeFileSync(join(worktree, CONFIG), configOfSlot(config, 2));
    expect(refusal).not.toThrow();
    writeFileSync(join(worktree, CONFIG), config);
  });
});
