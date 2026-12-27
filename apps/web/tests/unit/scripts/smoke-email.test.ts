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

it.each([
  ["null", "FAIL"],
  ['"a0010000-0000-4000-8000-000000000001"', "PASS"],
])("checks database identity even with a role claim (%s)", (actor, verdict) => {
  const script = `
    source "${SMOKE}"
    local_publishable_key() { echo key; }
    jwt_payload_json() { echo '{"app_role":"member"}'; }
    curl() {
      case "$*" in
        *get_my_actor_id*'Bearer token'*) echo "$ACTOR" ;;
        *auth/v1/token*) echo '{"access_token":"token"}' ;;
        *) return 1 ;;
      esac
    }
    smoke_app_role_claim || echo rejected`;
  const output = execFileSync("bash", ["-c", script], {
    encoding: "utf8",
    env: { ...process.env, ACTOR: actor },
  });
  expect(output).toContain(`${verdict}:`);
  expect(output.includes("rejected")).toBe(verdict === "FAIL");
});
