// @vitest-environment node
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { REPO_ROOT } from "../../utils/checkout-addresses";
import { fakeCommand, inATerminal, pathWith, writeFile } from "../../utils/script-sandbox";

vi.setConfig({ testTimeout: 30_000 });

const PREVIEW = "previewprojectref000";
const PRODUCTION = "productionprojectref";
const DECLARES_PRODUCTION = `[remotes.production]\nproject_id = "${PRODUCTION}"\n`;
const FAKE_CLI = `sql="\${!#}"
case "$*" in
  *" db query "*" --remote=${PREVIEW} --read-only "*) echo read >> "$SANDBOX/calls"; cat "$SANDBOX/state" ;;
  *" db query "*" --remote=${PREVIEW} --yes "*)
    echo write >> "$SANDBOX/calls"
    printf '%s' "$sql" > "$SANDBOX/written"
    [ -z "$WRITE_FAILS" ] || { echo '{"error":"permission denied"}'; exit 1; }
    cat "$SANDBOX/state-after" > "$SANDBOX/state" ;;
  *) echo "unexpected: $*" >> "$SANDBOX/calls"; exit 1 ;;
esac`;

const askForAccess: RequestListener = (request, response) => {
  const location = `https://vercel.com/sso-api?url=${encodeURIComponent(request.url ?? "")}`;
  response.writeHead(302, { location }).end();
};
const user = (email: string, is_missing: boolean) => ({ email, is_missing });
const NOBODY_YET = [user("admin@example.test", true), user("invited@example.test", true)];

let sandbox: string;
let preview: Server;
let address: string;
let answer: RequestListener;

const pathTo = (file: string) => join(sandbox, file);
const setState = (file: string, users: object[]) => writeFile(pathTo(file), JSON.stringify(users));

beforeAll(async () => {
  sandbox = mkdtempSync(join(tmpdir(), "create-test-users-"));
  for (const file of [
    "scripts/create-test-users.mts",
    "scripts/test-users-sql.mts",
    "scripts/supabase.sh",
    ".github/workflows/web-ci.yml",
    "apps/web/lib/routes.ts",
    "apps/web/lib/dev-toolbar/test-users.ts",
    "apps/web/lib/supabase/production-ref.ts",
    "apps/web/lib/supabase/config-settings.ts",
  ]) {
    cpSync(join(REPO_ROOT, file), pathTo(file));
  }
  fakeCommand(pathTo("bin"), "npx", FAKE_CLI);
  preview = createServer((request, response) => answer(request, response));
  await new Promise<void>((done) => preview.listen(0, "127.0.0.1", done));
  address = `http://127.0.0.1:${(preview.address() as AddressInfo).port}`;
});
afterAll(() => {
  preview.close();
  rmSync(sandbox, { recursive: true, force: true });
});
beforeEach(() => {
  answer = askForAccess;
  writeFile(pathTo("supabase/config.toml"), DECLARES_PRODUCTION);
  writeFile(pathTo("calls"), "");
  setState("state", NOBODY_YET);
  setState("state-after", []);
});
afterEach(() => rmSync(pathTo("written"), { force: true }));

interface Run {
  args?: string[];
  typed?: string | null;
  env?: Record<string, string>;
}

async function run({ args = [PREVIEW, address], typed = "yes", env = {} }: Run = {}) {
  const script = ["node", pathTo("scripts/create-test-users.mts"), ...args];
  const answers = { question: "Type yes to continue: ", yesTo: "", yes: typed ?? "", no: "" };
  const [command = "", ...rest] = typed === null ? script : inATerminal(answers, script);
  const child = spawn(command, rest, {
    env: { ...process.env, SANDBOX: sandbox, PATH: pathWith(pathTo("bin")), ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (text: Buffer) => (output += text.toString()));
  }
  const status = await new Promise<number | null>((done) => child.on("close", done));
  const calls = readFileSync(pathTo("calls"), "utf8").trim().split("\n").filter(Boolean);
  return { status, output, calls };
}

it("creates the missing users after a yes that names the project and the effect", async () => {
  const { status, output, calls } = await run();
  expect(calls).toEqual(["read", "write", "read"]);
  expect(status).toBe(0);
  expect(output).toMatch(
    new RegExp(`${PREVIEW}[^]*${address}[^]*admin@example\\.test[^]*Type yes[^]*in its case`),
  );
  expect(readFileSync(pathTo("written"), "utf8")).toContain("INSERT INTO auth.users");
});

it("asks nothing and writes nothing when every user is in its case", async () => {
  setState("state", []);
  const { status, output, calls } = await run({ typed: null });
  expect(status).toBe(0);
  expect(calls).not.toContain("write");
  expect(output).toContain("Every test user is in its case");
});

it("names the account that someone used, and creates nobody", async () => {
  setState("state", [user("admin@example.test", true), user("invited@example.test", false)]);
  const { status, output, calls } = await run();
  expect(status).toBe(1);
  expect(calls).toEqual(["read"]);
  expect(output).not.toContain("Type yes");
  expect(output).toMatch(/does not change an account that exists: invited@example\.test/);
});

it.each(["", "y", "no", "YES"])("writes nothing when the person types %j", async (typed) => {
  const { status, output, calls } = await run({ typed });
  expect(status).toBe(1);
  expect(calls).toEqual(["read"]);
  expect(output).toContain("Nothing was written");
});

it("writes nothing without a terminal", async () => {
  const { status, output, calls } = await run({ typed: null });
  expect(status).toBe(1);
  expect(calls).toEqual(["read"]);
  expect(output).toContain("only a person in a terminal");
});

it.each<[string, () => string[]]>([
  ["no arguments", () => []],
  ["no address", () => [PREVIEW]],
  ["an argument too many", () => [PREVIEW, address, "--yes"]],
  ["the address of a project as its ref", () => [`https://${PREVIEW}.supabase.co`, address]],
  ["a branch name as the ref", () => ["preview", address]],
  ["an address that is not one", () => [PREVIEW, "preview.example.com"]],
])("stops with %s", async (_what, args) => {
  const { status, output, calls } = await run({ args: args() });
  expect(status).toBe(1);
  expect(output).toContain("Usage:");
  expect(calls).toEqual([]);
});

it("refuses the production project", async () => {
  const { status, output, calls } = await run({ args: [PRODUCTION, address] });
  expect(status).toBe(1);
  expect(output).toContain(`${PRODUCTION} is the production project`);
  expect(calls).toEqual([]);
});

it.each([
  ["not declared", ""],
  ["a placeholder", '[remotes.production]\nproject_id = "<FILL_IN_PROD_REF>"'],
  ["unreadable", '[remotes.production]\nproject_id = "env(PRODUCTION_REF)"'],
])("stops when production is %s, because it cannot compare", async (_what, config) => {
  writeFile(pathTo("supabase/config.toml"), config);
  const { status, output, calls } = await run();
  expect(status).toBe(1);
  expect(output).toMatch(/\[remotes\.production\]/);
  expect(calls).toEqual([]);
});

it("accepts a Preview that answers 401", async () => {
  answer = (_request, response) => response.writeHead(401).end();
  expect((await run()).status).toBe(0);
});

const onlyFor = (isOpen: (url: string) => boolean, open: RequestListener): RequestListener => {
  return (request, response) =>
    (isOpen(request.url ?? "") ? open : askForAccess)(request, response);
};
it.each<[string, RequestListener]>([
  ["shows a page", (_request, response) => response.writeHead(200).end("login")],
  [
    "sends to its own login",
    (_request, response) => response.writeHead(302, { location: "/login" }).end(),
  ],
  [
    "sends to a site that only starts like Vercel",
    (_request, response) =>
      response.writeHead(302, { location: "https://vercel.com.example.com/sso-api?url=x" }).end(),
  ],
  ["fails", (_request, response) => response.writeHead(500).end()],
  [
    "protects its pages and not the sign-in route",
    onlyFor(
      (url) => url === "/api/test-user-sign-in",
      (_request, response) => response.writeHead(404).end(),
    ),
  ],
  [
    "protects the sign-in route and not its pages",
    onlyFor(
      (url) => url === "/",
      (_request, response) => response.writeHead(200).end("home"),
    ),
  ],
])("stops when the Preview %s", async (_what, open) => {
  answer = open;
  const { status, output, calls } = await run();
  expect(status).toBe(1);
  expect(output).toContain("without asking for access");
  expect(calls).toEqual([]);
});

it("stops when the Preview does not answer", async () => {
  const { status, output, calls } = await run({ args: [PREVIEW, "http://127.0.0.1:1"] });
  expect(status).toBe(1);
  expect(output).toContain("http://127.0.0.1:1 does not answer");
  expect(calls).toEqual([]);
});

it("says what the database answered when the write fails", async () => {
  const { status, output, calls } = await run({ env: { WRITE_FAILS: "1" } });
  expect(status).toBe(1);
  expect(output).toContain("permission denied");
  expect(calls).toEqual(["read", "write"]);
});

it("fails when a user is still missing after the write", async () => {
  setState("state-after", [user("invited@example.test", true)]);
  const { status, output } = await run();
  expect(status).toBe(1);
  expect(output).toContain("Still missing: invited@example.test");
});
