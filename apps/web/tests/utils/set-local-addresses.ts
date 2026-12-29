import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../../..");

const SUPABASE_SUITES = ["E2E", "SUPABASE_INTEGRATION"];
const WRITTEN_BY_SUPABASE_SUITES = ["SUPABASE_URL", "MAILPIT_URL"];
const KEYS = {
  SUPABASE_PUBLISHABLE_KEY: "PUBLISHABLE_KEY",
  SUPABASE_SERVICE_ROLE_KEY: "SECRET_KEY",
};

type Env = Record<string, string | undefined>;

const comparable = (address: string) =>
  address.replace("//localhost:", "//127.0.0.1:").replace(/\/$/, "");

function assertOwnAddress(name: string, inherited: string, own: string): void {
  if (comparable(inherited) === comparable(own)) return;
  throw new Error(
    `${name} is ${inherited} in this shell, but this checkout uses ${own}. ` +
      `This suite deletes and rewrites data, so it runs only on its own checkout: unset ${name}.`,
  );
}

function setLocalKeys(env: Env, checkout: string): void {
  if (env.GITHUB_ACTIONS === "true" && Object.keys(KEYS).every((name) => env[name])) return;
  const status = spawnSync("bash", ["scripts/supabase.sh", "status", "-o", "env"], {
    cwd: checkout,
    encoding: "utf8",
  });
  for (const [name, nameInSupabase] of Object.entries(KEYS)) {
    const own = new RegExp(`^${nameInSupabase}="?([^"\\n]+)`, "m").exec(status.stdout ?? "")?.[1];
    if (!own) {
      throw new Error(
        "The local Supabase of this checkout gave no keys. Run pnpm dev:start first.",
      );
    }
    if (env[name] && env[name] !== own) {
      throw new Error(`${name} in this shell is not the one of this checkout: unset ${name}.`);
    }
    env[name] = own;
  }
}

export function setLocalAddresses(env: Env = process.env, checkout = REPO_ROOT): void {
  const script = resolve(checkout, "scripts/local-ports.sh");
  const usesSupabase = SUPABASE_SUITES.some((flag) => env[flag] === "1");
  const written =
    env.E2E === "1" ? [...WRITTEN_BY_SUPABASE_SUITES, "APP_URL"] : WRITTEN_BY_SUPABASE_SUITES;
  const args = usesSupabase ? [script, "--own-database"] : [script];
  const output = execFileSync("bash", args, { encoding: "utf8", stdio: "pipe" });
  for (const [, name, value] of output.matchAll(/^(\w+)=(.+)$/gm)) {
    if (!name || !value) continue;
    const inherited = env[name];
    if (inherited && usesSupabase && written.includes(name)) {
      assertOwnAddress(name, inherited, value);
    }
    env[name] ??= value;
  }
  if (usesSupabase) setLocalKeys(env, checkout);
}
