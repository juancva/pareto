#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createBrowserClient } from "@supabase/ssr";
import { runFlow, ab, shot as _shot } from "./_lib/runner.mjs";
import { assert } from "./_lib/db-assert.mjs";

function shot(dir, name) {
  try {
    _shot(dir, name);
  } catch (e) {
    console.warn(`[shot] ${name} skipped: ${String(e).slice(0, 80)}`);
  }
}

const FLOW = "auth-login";
const SEED_EMAIL = "member@test.com";
const SEED_PASSWORD = "Ab12345678.";
const WRONG_PASSWORD = "WrongPassword999!";
const BASE = "http://localhost:3000";

const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter3`);
mkdirSync(RUN_DIR, { recursive: true });

import { readFileSync } from "node:fs";
function readEnv() {
  const raw = readFileSync(resolve("apps/web/.env.local"), "utf8");
  const lines = raw.split("\n");
  const get = (key) => {
    const line = lines.find((l) => l.startsWith(key + "="));
    return line
      ? line
          .slice(key.length + 1)
          .trim()
          .replace(/^["']|["']$/g, "")
      : "";
  };
  return {
    url: get("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  };
}

async function getAuthCookie(email, password) {
  const { url, anonKey } = readEnv();
  const cookiesToSet = [];
  const client = createBrowserClient(url, anonKey, {
    cookies: {
      getAll() {
        return [];
      },
      setAll(items) {
        cookiesToSet.push(...items);
      },
    },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data?.session) {
    return { session: null, error: error?.message ?? "no session", cookies: [] };
  }
  return { session: data.session, error: null, cookies: cookiesToSet };
}

function injectCookies(cookies) {
  for (const c of cookies) {
    ab(["cookies", "set", c.name, c.value, "--url", BASE]);
  }
}

function clearCookies(cookies) {
  for (const c of cookies) {
    try {
      ab(["cookies", "delete", c.name, "--url", BASE]);
    } catch {}
  }
}

const {
  session: goodSession,
  error: authError,
  cookies: authCookies,
} = await getAuthCookie(SEED_EMAIL, SEED_PASSWORD);

if (authError) {
  console.error(`[${FLOW}] FATAL: Supabase auth failed: ${authError}`);
  process.exit(2);
}
console.log(`[${FLOW}] Got session for ${goodSession.user.email}, ${authCookies.length} cookie(s)`);

writeFileSync(
  `${RUN_DIR}/session-meta.json`,
  JSON.stringify(
    {
      email: goodSession.user.email,
      cookies: authCookies.map((c) => ({ name: c.name, valueLen: c.value.length })),
    },
    null,
    2,
  ),
);

const results = await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  await step("C2: open /portal/dashboard without auth cookie", () => {
    ab(["open", `${BASE}/portal/dashboard`]);
    ab(["wait", "3000"]);
    shot(RUN_DIR, "01-unauthenticated-portal-attempt");
  });

  await step("C2: assert redirect to /login", () => {
    const url = ab(["get", "url"]);
    assert(
      url.includes("/login"),
      `expected redirect to /login for unauthenticated access, got: ${url.trim()}`,
    );
  });

  await step("C1: open homepage (establish origin for cookie)", () => {
    ab(["open", BASE]);
    ab(["wait", "2000"]);
  });

  await step("C1: inject Supabase auth cookies", () => {
    injectCookies(authCookies);
  });

  await step("C1: navigate to /portal/dashboard", () => {
    ab(["open", `${BASE}/portal/dashboard`]);
    ab(["wait", "3000"]);
    shot(RUN_DIR, "02-portal-after-cookie-inject");
  });

  await step("C1: assert on /portal/dashboard (not redirected to /login)", () => {
    const url = ab(["get", "url"]);
    assert(
      url.includes("/portal/dashboard"),
      `expected /portal/dashboard after cookie inject, got: ${url.trim()}`,
    );
  });

  await step("C1: assert dashboard content visible", () => {
    const text = ab(["eval", "document.body.innerText"]);
    const isLoginForm = text.toLowerCase().includes("enter your email below to login");
    assert(!isLoginForm, `still showing login form after auth. Body:\n${text.slice(0, 300)}`);
  });

  await step("C1: clean up — clear auth cookies", () => {
    clearCookies(authCookies);
  });

  await step("C3: wrong password → API returns error", async () => {
    const { session, error } = await getAuthCookie(SEED_EMAIL, WRONG_PASSWORD);
    assert(
      error != null,
      `expected auth error for wrong password, got session: ${JSON.stringify(session)}`,
    );
    const msg = (error ?? "").toLowerCase();
    assert(
      msg.includes("invalid") ||
        msg.includes("credentials") ||
        msg.includes("email") ||
        msg.includes("password"),
      `expected credential error message, got: "${error}"`,
    );
  });

  await step("C3: wrong password → no session returned", async () => {
    const { session } = await getAuthCookie(SEED_EMAIL, WRONG_PASSWORD);
    assert(
      session == null,
      `expected null session for wrong password, got user: ${session?.user?.email}`,
    );
  });
});

process.exit(results.status === "pass" ? 0 : 1);
