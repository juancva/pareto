import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const SCRIPT = resolve(__dirname, "../../../../scripts/local-ports.sh");

const SUPABASE_SUITES = ["E2E", "SUPABASE_INTEGRATION"];
const WRITTEN_BY_SUPABASE_SUITES = ["SUPABASE_URL", "MAILPIT_URL"];

const comparable = (address: string) =>
  address.replace("//localhost:", "//127.0.0.1:").replace(/\/$/, "");

function assertOwnAddress(name: string, inherited: string, own: string): void {
  if (comparable(inherited) === comparable(own)) return;
  throw new Error(
    `${name} is ${inherited} in this shell, but this checkout uses ${own}. ` +
      `This suite deletes and rewrites data, so it runs only on its own checkout: unset ${name}.`,
  );
}

export function setLocalAddresses(env: Record<string, string | undefined> = process.env): void {
  const output = execFileSync("bash", [SCRIPT], { encoding: "utf8" });
  const usesSupabase = SUPABASE_SUITES.some((flag) => env[flag] === "1");
  for (const [, name, value] of output.matchAll(/^(\w+)=(.+)$/gm)) {
    if (!name || !value) continue;
    const inherited = env[name];
    if (inherited && usesSupabase && WRITTEN_BY_SUPABASE_SUITES.includes(name)) {
      assertOwnAddress(name, inherited, value);
    }
    env[name] ??= value;
  }
}
