export function requireSuiteEnv(flag: "SUPABASE_INTEGRATION" | "E2E"): boolean {
  const on = process.env[flag] === "1";
  if (!on && process.env.CI === "true") {
    throw new Error(
      `[test-health] ${flag}=1 was expected in CI but is not set. ` +
        "Refusing to skip silently (that would report a false green). " +
        `Set ${flag}=1 in the CI job, or run this suite outside CI to skip it.`,
    );
  }
  return on;
}
