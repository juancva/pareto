#!/usr/bin/env node

import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { runFlow, ab, shot } from "./_lib/runner.mjs";
import {
  cleanupNamespace,
  findProfileByEmail,
  admin as dbAdmin,
  assert,
  loginAsUser,
} from "./_lib/db-assert.mjs";

const FLOW = "admin-users";
const TS = Date.now();
const TARGET_EMAIL = `qa-admin-target-${TS}@example.com`;
const ADMIN_EMAIL = "admin@test.com";
const PASSWORD = "Ab12345678.";
const BASE_URL = "http://localhost:3000";
const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter1`);

mkdirSync(RUN_DIR, { recursive: true });

async function createTargetUser() {
  const { data, error } = await dbAdmin.auth.admin.createUser({
    email: TARGET_EMAIL,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { first_name: "QA", last_name: "Target" },
  });
  if (error) throw new Error(`Failed to create target user: ${error.message}`);
  return data.user;
}

async function findAuditLogForTarget(userId, action) {
  const { data, error } = await dbAdmin
    .from("audit_logs")
    .select("*")
    .eq("entity_id", userId)
    .eq("action", action)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  await cleanupNamespace("qa-admin-target-");

  let targetUser;
  await step("db: create target user", async () => {
    targetUser = await createTargetUser();
    assert(targetUser?.id, "target user id missing after creation");
  });

  await step("login as admin", async () => {
    await loginAsUser(ADMIN_EMAIL, PASSWORD, { ab, baseUrl: BASE_URL });
    shot(RUN_DIR, "01-logged-in");
  });

  await step("navigate to /admin/users", () => {
    ab(["open", `${BASE_URL}/admin/users`]);
    ab(["wait", "3500"]);
    shot(RUN_DIR, "02-admin-users");
  });

  await step("assert users table visible", () => {
    const snap = ab(["snapshot"]);
    assert(snap.includes("Users") || snap.includes("user"), "users heading not found");
  });

  await step("search by target email", () => {
    ab(["fill", 'input[aria-label="Search users"]', TARGET_EMAIL]);
    ab(["wait", "1500"]);
    shot(RUN_DIR, "03-search-result");
    const snap = ab(["snapshot"]);
    assert(
      snap.toLowerCase().includes("qa") || snap.includes(TARGET_EMAIL),
      "target user not found in search results",
    );
  });

  await step("clear search and assert pagination", () => {
    ab(["fill", 'input[aria-label="Search users"]', ""]);
    ab(["wait", "1500"]);
    shot(RUN_DIR, "04-all-users");
    const snap = ab(["snapshot"]);
    assert(snap.match(/of\s+\d+/i) || snap.match(/\d+\s+user/i), "pagination total not found");
  });

  await step("search target for action", () => {
    ab(["fill", 'input[aria-label="Search users"]', TARGET_EMAIL]);
    ab(["wait", "1500"]);
  });

  await step("open row actions for target", () => {
    ab(["click", 'button[aria-label="Row actions"]']);
    ab(["wait", "500"]);
    shot(RUN_DIR, "05-dropdown-open");
  });

  await step("click change role to admin", () => {
    ab(["click", ':text("Change role to admin")']);
    ab(["wait", "500"]);
    shot(RUN_DIR, "06-confirm-dialog");
  });

  await step("confirm role change dialog", () => {
    ab(["click", ':text("Confirm")']);
    ab(["wait", "2000"]);
    shot(RUN_DIR, "07-after-role-change");
  });

  await step("db: assert role = admin", async () => {
    const profile = await findProfileByEmail(TARGET_EMAIL);
    assert(profile, "profile not found after role change");
    assert(profile.app_role === "admin", `expected app_role=admin, got ${profile.app_role}`);
  });

  await step("db: assert audit_log ROLE_CHANGED", async () => {
    const log = await findAuditLogForTarget(targetUser.id, "user.role_changed");
    assert(log, "audit_log row for user.role_changed not found");
  });

  await step("open row actions again to revert role", () => {
    ab(["click", 'button[aria-label="Row actions"]']);
    ab(["wait", "500"]);
  });

  await step("revert role to standard", () => {
    ab(["click", ':text("Change role to standard")']);
    ab(["wait", "500"]);
    ab(["click", ':text("Confirm")']);
    ab(["wait", "2000"]);
  });

  await step("open row actions to deactivate", () => {
    ab(["click", 'button[aria-label="Row actions"]']);
    ab(["wait", "500"]);
    shot(RUN_DIR, "08-dropdown-deactivate");
  });

  await step("click deactivate", () => {
    ab(["click", ':text("Deactivate")']);
    ab(["wait", "500"]);
    shot(RUN_DIR, "09-deactivate-dialog");
  });

  await step("confirm deactivation", () => {
    ab(["click", ':text("Confirm")']);
    ab(["wait", "2000"]);
    shot(RUN_DIR, "10-after-deactivate");
  });

  await step("assert Deactivated badge visible", () => {
    const snap = ab(["snapshot"]);
    assert(snap.includes("Deactivated"), "Deactivated badge not visible after deactivation");
  });

  await step("db: assert is_active = false", async () => {
    const profile = await findProfileByEmail(TARGET_EMAIL);
    assert(profile, "profile not found after deactivation");
    assert(profile.is_active === false, `expected is_active=false, got ${profile.is_active}`);
  });

  await step("db: assert audit_log USER_DEACTIVATED", async () => {
    await new Promise((r) => setTimeout(r, 1000));
    const log = await findAuditLogForTarget(targetUser.id, "user.deactivated");
    assert(log, "audit_log row for user.deactivated not found");
  });

  await step("reactivate target user", () => {
    ab(["click", 'button[aria-label="Row actions"]']);
    ab(["wait", "500"]);
    ab(["click", ':text("Reactivate")']);
    ab(["wait", "500"]);
    ab(["click", ':text("Confirm")']);
    ab(["wait", "2000"]);
    shot(RUN_DIR, "11-reactivated");
  });

  await step("assert no console errors", () => {
    const errors = ab(["errors"]);
    const relevantErrors = errors
      .split("\n")
      .filter((l) => l.trim() && !l.includes("favicon") && !l.includes("[HMR]"));
    assert(relevantErrors.length === 0, `unexpected page errors: ${relevantErrors.join("; ")}`);
  });

  await step("assert no 5xx network errors", () => {
    const net = ab(["network", "requests", "--filter", "5.."]);
    const lines = net.split("\n").filter((l) => l.trim());
    assert(lines.length === 0, `unexpected 5xx requests: ${lines.join("; ")}`);
  });

  await cleanupNamespace("qa-admin-target-");
});
