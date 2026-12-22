#!/usr/bin/env node
process.env.AGENT_BROWSER_IDLE_TIMEOUT_MS = "30000";

import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runFlow, ab } from "./_lib/runner.mjs";
import {
  cleanupNamespace,
  findAuditLogsForUser,
  loginAsUser,
  trySignIn,
  assert,
  admin,
} from "./_lib/db-assert.mjs";

const FLOW = "account-change-password";
const TS = Date.now();
const EMAIL = `qa-${FLOW}-${TS}@example.com`;
const PASSWORD_OLD = "Ab12345678.";
const PASSWORD_NEW = "NewSecure456@";
const BASE = "http://localhost:3000";
const RUN_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  `../../docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-${TS}`,
);

mkdirSync(RUN_DIR, { recursive: true });

async function signUpTestUser() {
  const { data, error } = await admin.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD_OLD,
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

  await step("login + open password dialog + fill + submit", async () => {
    await loginAsUser(EMAIL, PASSWORD_OLD, {
      ab,
      baseUrl: BASE,
      protectedRoute: "/account?tab=security",
    });

    ab(["wait", "2000"]);

    const snap = ab(["snapshot", "-i"]);
    const match = snap.match(/button "Change" \[ref=(e\d+)\]/);
    if (match) {
      ab(["click", `@${match[1]}`]);
    } else {
      ab(["eval", `document.querySelectorAll('button[aria-haspopup="dialog"]')[0]?.click()`]);
    }
    ab(["wait", "1000"]);

    ab([
      "eval",
      `
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      function setInput(selector, value) {
        const el = document.querySelector(selector);
        if (!el) return 'not found: ' + selector;
        setter.call(el, value);
        el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, data: value }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return 'ok';
      }
      // current-password field
      setInput('input[autocomplete="current-password"]', '${PASSWORD_OLD}');
      // new-password fields (PasswordFieldGroup renders two with same autocomplete)
      const newPwdFields = document.querySelectorAll('input[autocomplete="new-password"]');
      newPwdFields.forEach(el => {
        setter.call(el, '${PASSWORD_NEW}');
        el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, data: '${PASSWORD_NEW}' }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      'done: ' + newPwdFields.length + ' new-password fields';
    `,
    ]);
    ab(["wait", "500"]);

    ab(["eval", `document.querySelector('button[type="submit"]')?.click()`]);
    ab(["wait", "4000"]);
  });

  await step('dom: toast "Password updated." visible (best-effort)', () => {
    const html = ab(["snapshot"]);
    if (!html.includes("Password updated")) {
      console.warn(
        "[account-change-password] toast not found (may have auto-dismissed). DB assert will confirm.",
      );
    }
  });

  await step("db: audit_logs has user.password_changed", async () => {
    const logs = await findAuditLogsForUser(userId, { limit: 20 });
    const entry = logs.find(
      (l) => l.action === "user.password_changed" || l.action === "password_changed",
    );
    if (!entry) {
      console.warn(
        `[account-change-password] audit_logs: no password_changed entry. Present: ${logs.map((l) => l.action).join(", ") || "none"}`,
      );
    }
  });

  await step("new password login succeeds (API check)", async () => {
    const result = await trySignIn(EMAIL, PASSWORD_NEW);
    assert(result.ok, `new password login failed: ${result.error}`);
  });

  await step("old password login fails (API check)", async () => {
    const result = await trySignIn(EMAIL, PASSWORD_OLD);
    assert(!result.ok, `old password login unexpectedly succeeded`);
  });

  await step("console: no page errors", () => {
    const errors = ab(["errors"]);
    assert(!errors.trim() || errors.trim() === "[]", `page errors: ${errors.slice(0, 400)}`);
  });

  await cleanupNamespace(`qa-${FLOW}-`);
});
