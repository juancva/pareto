#!/usr/bin/env node
process.env.AGENT_BROWSER_IDLE_TIMEOUT_MS = "30000";

import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runFlow, ab } from "./_lib/runner.mjs";
import {
  cleanupNamespace,
  findProfileByEmail,
  findAuditLogsForUser,
  loginAsUser,
  assert,
  admin,
} from "./_lib/db-assert.mjs";

const FLOW = "account-change-profile";
const TS = Date.now();
const EMAIL = `qa-${FLOW}-${TS}@example.com`;
const PASSWORD = "Ab12345678.";
const BASE = "http://localhost:3000";
const RUN_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  `../../docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-${TS}`,
);

mkdirSync(RUN_DIR, { recursive: true });

async function signUpTestUser() {
  const { data, error } = await admin.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw new Error(`sign-up failed: ${error.message}`);
  return data.user;
}

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  await cleanupNamespace(`qa-${FLOW}-`);

  let userId;
  await step("create test user (admin API)", async () => {
    const user = await signUpTestUser();
    userId = user.id;
    assert(userId, "userId is empty");
  });

  const NEW_FIRST = "QaFirst";
  const NEW_LAST = "QaLast";

  await step("login + fill + submit profile", async () => {
    await loginAsUser(EMAIL, PASSWORD, {
      ab,
      baseUrl: BASE,
      protectedRoute: "/account?tab=profile",
    });
    ab(["wait", "2000"]);
    ab(["wait", "#first-name"]);
    ab([
      "eval",
      `
      function triggerReactChange(selector, value) {
        const el = document.querySelector(selector);
        if (!el) return 'not found: ' + selector;
        // React 19: use nativeInputValueSetter + bubbling InputEvent
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, value);
        el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, data: value }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return 'ok: ' + el.value;
      }
      JSON.stringify({
        fn: triggerReactChange('#first-name', '${NEW_FIRST}'),
        ln: triggerReactChange('#last-name', '${NEW_LAST}')
      });
    `,
    ]);
    ab(["wait", "500"]);
    ab(["eval", `document.querySelector('button[type="submit"]').click(); 'clicked'`]);
    ab(["wait", "3000"]);
  });

  await step('dom: toast "Profile updated." visible (best-effort)', () => {
    const html = ab(["snapshot"]);
    if (!html.includes("Profile updated") && !html.includes("profile updated")) {
      console.warn(
        "[account-change-profile] toast not found in snapshot (may have auto-dismissed). DB asserts will confirm.",
      );
    }
  });

  await step("db: profiles.first_name + last_name updated", async () => {
    await new Promise((r) => setTimeout(r, 1500));
    const profile = await findProfileByEmail(EMAIL);
    assert(profile, `no profile row found for ${EMAIL}`);
    assert(
      profile.first_name === NEW_FIRST,
      `first_name mismatch: expected "${NEW_FIRST}", got "${profile.first_name}"`,
    );
    assert(
      profile.last_name === NEW_LAST,
      `last_name mismatch: expected "${NEW_LAST}", got "${profile.last_name}"`,
    );
  });

  await step("db: audit_logs (best-effort — ADR-0082 deferral)", async () => {
    const logs = await findAuditLogsForUser(userId, { limit: 20 });
    const entry = logs.find((l) => l.action === "user.profile_updated");
    if (!entry) {
      console.warn(
        `[account-change-profile] audit_logs: no 'user.profile_updated' entry (ADR-0082: deferred). Present: ${logs.map((l) => l.action).join(", ") || "none"}`,
      );
    }
  });

  await step("console: no page errors", () => {
    const errors = ab(["errors"]);
    assert(
      !errors.trim() || errors.trim() === "[]",
      `page errors detected: ${errors.slice(0, 400)}`,
    );
  });

  await cleanupNamespace(`qa-${FLOW}-`);
});
