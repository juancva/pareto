/**
 * Fail-loud env gate for integration / E2E suites.
 *
 * Why this exists:
 *   These suites gate on an env var (`SUPABASE_INTEGRATION` / `E2E`) so the default
 *   `pnpm test` (unit-only) stays fast and needs no Supabase. The trap is that a plain
 *   `describe.skipIf(!RUN)` SILENTLY PASSES when the var is unset, so a CI job that was
 *   supposed to run the suite but forgot to set the var reports a false green. That is
 *   exactly how the integration + E2E suites rotted undetected (no CI gate ran them).
 *
 * Behavior:
 *   - Locally (no `CI`): a missing flag means "skip this suite" (returns false). Unchanged
 *     dev loop, no Supabase prerequisite for `pnpm test`.
 *   - In CI (`process.env.CI === "true"`, set automatically by GitHub Actions): a missing
 *     flag is a misconfiguration. We THROW so the job fails loudly instead of skipping.
 *
 * Scope: enforces ONLY the primary flag. Secondary opt-in gates (e.g. `E2E_CONFIRMATIONS`)
 * stay plain `&&` checks at the call site and may still skip in CI on purpose.
 *
 * @returns the boolean to pass to `describe.skipIf(!RUN)`.
 */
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
