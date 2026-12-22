const SUITE_FLAGS = ["E2E", "SUPABASE_INTEGRATION", "SSR_SMOKE"];
const UNUSED_BY_A_SKIPPED_SUITE = "http://localhost:1";

export function isSuiteOn(): boolean {
  return SUITE_FLAGS.some((flag) => process.env[flag] === "1");
}

export function suiteAddress(name: "APP_URL" | "SUPABASE_URL" | "MAILPIT_URL"): string {
  if (!isSuiteOn()) return UNUSED_BY_A_SKIPPED_SUITE;
  const address = process.env[name];
  if (!address) {
    throw new Error(
      `${name} is not set. vitest.config.ts takes it from supabase/config.toml: run the suite with that config.`,
    );
  }
  return address;
}
