import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { namesProject, readProductionRef } from "../apps/web/lib/supabase/production-ref.ts";
import { createMissingUsers, findUsersOutOfTheirCase } from "./test-users-sql.mts";

interface UserOutOfItsCase {
  email: string;
  is_missing: boolean;
}

const USAGE = "Usage: pnpm test-users:create <ref of the Preview project> <address of the Preview>";
const PROJECT_REF = /^[a-z0-9]{20}$/;
const SUPABASE = fileURLToPath(new URL("supabase.sh", import.meta.url));
const CONFIG = new URL("../supabase/config.toml", import.meta.url);
const VERCEL_SIGN_IN = "https://vercel.com/sso-api";

function readArguments([ref = "", address = "", ...surplus]: string[]) {
  if (!PROJECT_REF.test(ref) || !URL.canParse(address) || surplus.length > 0) {
    throw new Error(USAGE);
  }
  return { ref, address: new URL(address).origin };
}

function refuseProduction(ref: string): void {
  const production = readProductionRef(readFileSync(CONFIG, "utf8"));
  if (!production) {
    throw new Error(
      'supabase/config.toml does not say which project is the production one, so nothing proves that this is another. Write it there first:\n[remotes.production]\nproject_id = "<ref>"',
    );
  }
  if (namesProject(ref, production)) {
    throw new Error(`${ref} is the production project. Test users never go there.`);
  }
}

async function asksForAccess(address: string, method: string): Promise<boolean> {
  const { status, headers } = await fetch(address, { method, redirect: "manual" }).catch(
    (cause: unknown) => {
      throw new Error(`${address} does not answer.`, { cause });
    },
  );
  const goesToVercel = headers.get("location")?.startsWith(`${VERCEL_SIGN_IN}?`) ?? false;
  return status === 401 || (status === 302 && goesToVercel);
}

async function refusePublicAddress(address: string): Promise<void> {
  const signInRoute = `${address}/api/test-user-sign-in`;
  for (const [page, method] of [
    [address, "GET"],
    [signInRoute, "POST"],
  ] as const) {
    if (await asksForAccess(page, method)) continue;
    throw new Error(
      `${page} answers without asking for access, so anyone could sign in as a test user. In Vercel, turn on Vercel Authentication for the previews.`,
    );
  }
}

function runSql(ref: string, mode: "--read-only" | "--yes", sql: string): string {
  const options = ["--output-format", "json", "--agent", "no", `--remote=${ref}`, mode];
  const { status, stdout } = spawnSync("bash", [SUPABASE, "db", "query", ...options, sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (status !== 0) throw new Error(`Supabase did not run the query on ${ref}. ${stdout}`);
  return stdout;
}

function readUsersOutOfTheirCase(ref: string) {
  const users: UserOutOfItsCase[] = JSON.parse(
    runSql(ref, "--read-only", findUsersOutOfTheirCase()),
  );
  const emailsOf = (isMissing: boolean) =>
    users.filter((user) => user.is_missing === isMissing).map(({ email }) => email);
  return { missing: emailsOf(true), changed: emailsOf(false) };
}

function refuseChangedUsers(changed: string[]): void {
  if (changed.length === 0) return;
  throw new Error(
    `Someone used these accounts and they are no longer in their case. This command does not change an account that exists: ${changed.join(", ")}`,
  );
}

async function waitForYes(): Promise<void> {
  if (!process.stdin.isTTY) {
    throw new Error("Nothing was written: only a person in a terminal can say yes to this.");
  }
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question("Type yes to continue: ");
  terminal.close();
  if (answer.trim() !== "yes") throw new Error("Nothing was written.");
}

async function createTestUsers(args: string[]): Promise<void> {
  const { ref, address } = readArguments(args);
  refuseProduction(ref);
  await refusePublicAddress(address);

  const { missing, changed } = readUsersOutOfTheirCase(ref);
  refuseChangedUsers(changed);
  if (missing.length > 0) {
    console.log(`Supabase project: ${ref}, which is not the production one`);
    console.log(`Preview: ${address}, which asks for access`);
    console.log(`Effect: creates ${missing.join(", ")}`);
    console.log(
      "Whoever can open that Preview will be able to sign in as them, App Admin included.",
    );
    await waitForYes();
    runSql(ref, "--yes", createMissingUsers());

    const left = readUsersOutOfTheirCase(ref);
    if (left.missing.length > 0) throw new Error(`Still missing: ${left.missing.join(", ")}`);
    refuseChangedUsers(left.changed);
  }
  console.log(`Every test user is in its case in ${ref}.`);
}

try {
  await createTestUsers(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
