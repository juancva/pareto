// @vitest-environment node
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const SMOKE = resolve(__dirname, "../../../../../.claude/skills/setup-providers/scripts/smoke.sh");

it("signs the throwaway user up in this checkout, not at an inherited address", () => {
  const script = `
    source "${SMOKE}"
    parse_supabase_status() { echo local_running; }
    local_publishable_key() { echo key; }
    sleep() { :; }
    curl() { echo "$*" >&2; echo 200; }
    smoke_email_local 2>&1 || true`;
  const output = execFileSync("bash", ["-c", script], {
    encoding: "utf8",
    env: { ...process.env, SUPABASE_API_URL: "https://other.supabase.co" },
  });
  expect(output).toMatch(/http:\/\/127\.0\.0\.1:\d+\/auth\/v1\/signup/);
  expect(output).not.toContain("other.supabase.co");
});
