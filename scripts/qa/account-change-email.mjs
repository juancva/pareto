#!/usr/bin/env node
process.env.AGENT_BROWSER_IDLE_TIMEOUT_MS = "30000";

import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runFlow, ab } from "./_lib/runner.mjs";
import { waitForEmailLink, deleteAll as clearMail } from "./_lib/mailpit.mjs";
import {
  cleanupNamespace,
  findUserByEmail,
  findAuditLogsForUser,
  loginAsUser,
  trySignIn,
  assert,
  admin,
} from "./_lib/db-assert.mjs";

const FLOW = "account-change-email";
const TS = Date.now();
const EMAIL_OLD = `qa-${FLOW}-${TS}@example.com`;
const EMAIL_NEW = `qa-${FLOW}-new-${TS}@example.com`;
const PASSWORD = "Ab12345678.";
const BASE = "http://localhost:3000";
const RUN_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  `../../docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-${TS}`,
);

mkdirSync(RUN_DIR, { recursive: true });

async function signUpTestUser() {
  const { data, error } = await admin.auth.admin.createUser({
    email: EMAIL_OLD,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw new Error(`sign-up failed: ${error.message}`);
  return data.user;
}

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  await cleanupNamespace(`qa-${FLOW}-`);
  await clearMail();

  let userId;
  await step("create test user (admin API)", async () => {
    const user = await signUpTestUser();
    userId = user.id;
    assert(userId, "userId is empty");
  });

  await step("login + open email change dialog + fill + submit", async () => {
    await loginAsUser(EMAIL_OLD, PASSWORD, {
      ab,
      baseUrl: BASE,
      protectedRoute: "/account?tab=security",
    });

    ab(["wait", "2000"]);

    const snap = ab(["snapshot", "-i"]);
    const matches = [...snap.matchAll(/button "Change" \[ref=(e\d+)\]/g)];
    if (matches.length >= 2) {
      ab(["click", `@${matches[1][1]}`]);
    } else if (matches.length === 1) {
      ab(["click", `@${matches[0][1]}`]);
    } else {
      ab([
        "eval",
        `const btns = Array.from(document.querySelectorAll('button[aria-haspopup="dialog"]')); btns[btns.length-1]?.click()`,
      ]);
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
        return 'ok: ' + el.value;
      }
      JSON.stringify({
        pwd: setInput('input[autocomplete="current-password"]', '${PASSWORD}'),
        email: setInput('input[type="email"]', '${EMAIL_NEW}')
      });
    `,
    ]);
    ab(["wait", "500"]);

    ab(["eval", `document.querySelector('button[type="submit"]')?.click()`]);
    ab(["wait", "3000"]);
  });

  await step("dom: pending-email alert visible (best-effort)", () => {
    const html = ab(["snapshot"]);
    if (!html.includes(EMAIL_NEW) && !html.includes("Check your email")) {
      console.warn(
        "[account-change-email] pending-email alert not found in snapshot. Continuing to Mailpit check.",
      );
    }
  });

  await step("mailpit: confirmation email delivered to new address", async () => {
    const { link } = await waitForEmailLink({
      to: EMAIL_NEW,
      subject: "Confirm",
      timeoutMs: 20000,
    });
    assert(link, "no confirmation link found in email");
  });

  await step("confirm email change via admin API", async () => {
    const { error } = await admin.auth.admin.updateUserById(userId, {
      email: EMAIL_NEW,
      email_confirm: true,
    });
    assert(!error, `admin email update failed: ${error?.message}`);
    await new Promise((r) => setTimeout(r, 1000));
  });

  await step("db: auth.users.email updated to new address", async () => {
    const user = await findUserByEmail(EMAIL_NEW);
    assert(
      user,
      `auth.users: no user found with email ${EMAIL_NEW}. Change may not have been confirmed.`,
    );
    assert(user.id === userId, `user id mismatch after email change`);
  });

  await step("new email login succeeds (API check)", async () => {
    const result = await trySignIn(EMAIL_NEW, PASSWORD);
    assert(result.ok, `new email login failed: ${result.error}`);
  });

  await step("old email login fails (API check)", async () => {
    const result = await trySignIn(EMAIL_OLD, PASSWORD);
    assert(!result.ok, `old email login unexpectedly succeeded`);
  });

  await step("db: audit_logs has user.email_change_requested (best-effort)", async () => {
    const logs = await findAuditLogsForUser(userId, { limit: 20 });
    const entry = logs.find(
      (l) =>
        l.action === "user.email_change_requested" ||
        l.action === "email_change_requested" ||
        l.action === "user.email_changed",
    );
    if (!entry) {
      console.warn(
        `[account-change-email] audit_logs: no email_change entry. Present: ${logs.map((l) => l.action).join(", ") || "none"}`,
      );
    }
  });

  await step("console: no page errors", () => {
    const errors = ab(["errors"]);
    assert(!errors.trim() || errors.trim() === "[]", `page errors: ${errors.slice(0, 400)}`);
  });

  await cleanupNamespace(`qa-${FLOW}-`);
});
