// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeCommand } from "../../utils/script-sandbox";

const SECRET = "sentinel-secret";
const LINK = `http://localhost:3000/confirm?token_hash=${SECRET}`;
const HAS_THE_FORM_READY = 'case "$*" in *"Object.keys("*) echo __reactProps; exit 0;; esac; ';
const ECHOES_EVERYTHING = 'echo "$*"; echo "$*" >&2; exit 3';

let sandbox: string;

async function browserThat(script: string) {
  fakeCommand(sandbox, "agent-browser", script);
  vi.stubEnv("AGENT_BROWSER_BIN", join(sandbox, "agent-browser"));
  vi.resetModules();
  return import("../../e2e/auth/helpers/agent-browser");
}
type Browser = Awaited<ReturnType<typeof browserThat>>;

const failureOf = async (action: Promise<unknown>) => {
  const error = await action.then(
    () => expect.unreachable("the action must fail"),
    (reason: unknown) => reason,
  );
  return inspect(error, { depth: 5 });
};

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "agent-browser-"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(sandbox, { recursive: true, force: true });
});

const withASecret = {
  open: LINK,
  cookies: { name: "sb-auth-token", value: SECRET, domain: "localhost" },
  fill: SECRET,
};

it.each([
  ["fails", ECHOES_EVERYTHING, undefined, /exited 3/],
  ["hangs", "exec sleep 5", 200, /timed out/],
])("names the operation and shows no secret when the browser %s", async (_, script, ms, says) => {
  const browser = await browserThat(HAS_THE_FORM_READY + script);
  const opts = { timeoutMs: ms };
  const failures = {
    open: failureOf(browser.open(withASecret.open, opts)),
    cookies: failureOf(browser.setCookie(withASecret.cookies, opts)),
    eval: failureOf(browser.fill("#password", withASecret.fill, opts)),
  };
  for (const [operation, pending] of Object.entries(failures)) {
    const failure = await pending;
    expect(failure).toMatch(new RegExp(`agent-browser ${operation} ${says.source} .*\\d+ms`));
    expect(failure).not.toContain(SECRET);
  }
});

it("replaces a text in one command, because a render between two would bring the old text back", async () => {
  const browser = await browserThat(
    `${HAS_THE_FORM_READY}echo "$1" >> "${join(sandbox, "commands")}"; echo true`,
  );
  await browser.fill("#code", "123456");
  expect(readFileSync(join(sandbox, "commands"), "utf8")).toBe("eval\n");
});

it("shows no argument when the browser is not installed", async () => {
  const browser = await browserThat("");
  rmSync(join(sandbox, "agent-browser"));
  const failure = await failureOf(browser.open(LINK));
  expect(failure).toContain("ENOENT");
  expect(failure).not.toContain(SECRET);
});

it("shows what the browser says about a click, without the query of an address", async () => {
  const browser = await browserThat(
    `[ "$1" = click ] || exit 0; echo "Element is covered at ${LINK}" >&2; exit 1`,
  );
  const failure = await failureOf(browser.click("#save"));
  expect(failure).toContain("Element is covered at http://localhost:3000/confirm");
  expect(failure).not.toContain(SECRET);
});

it.each([
  ["an address", (browser: Browser) => browser.waitForUrlContains("/portal", 50), /"\/portal"/],
  ["an element", (browser: Browser) => browser.waitForSelector("#code"), /#code/],
])("shows the page and its text, without any query, when %s never comes", async (_, wait, says) => {
  const browser = await browserThat(
    `[ "$1" = wait ] && exit 1; echo "/confirm?token_hash=${SECRET}"; echo "Link expired, see ${LINK}"`,
  );
  const failure = await failureOf(wait(browser));
  expect(failure).toMatch(new RegExp(`${says.source}[^]*/confirm[^]*Link expired`));
  expect(failure).not.toContain(SECRET);
});
