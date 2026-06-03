/**
 * AI chat route E2E suite (/api/ai/chat).
 *
 * @priority P2 - AI streaming endpoint; the security guards (auth, graceful
 *   degradation without a provider key) matter more than the stream content.
 * @type E2E (real dev server + real local Supabase for auth). Uses fetch directly:
 *   this is an API route, so a browser adds nothing.
 * @gate process.env.E2E === "1". The streaming positive additionally needs
 *   OPENROUTER_API_KEY (skipped when absent, as it is on the local stack).
 * @pre-req `pnpm dev` + `pnpm supabase:start`.
 *
 * Run: E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * What this covers (apps/web/app/api/ai/chat/route.ts):
 *   - unauthenticated POST -> 401 (the auth guard, no key needed)
 *   - authenticated POST without a configured model -> 503 clean degradation
 *     (getModel() returns null when OPENROUTER_API_KEY is unset)
 *   - authenticated POST WITH a key -> a streamed response (gated on the key)
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient, SUPABASE_URL } from "./auth/helpers/supabase-admin";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("E2E");
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
// 503 path runs only when the server truly has no model key. The live streaming
// path is opt-in via AI_CHAT_LIVE=1 (never auto-run on key presence: a live
// provider call is flaky/costly and out of scope for a default e2e pass).
const HAS_MODEL_KEY = Boolean(process.env.OPENROUTER_API_KEY);
const RUN_LIVE = process.env.AI_CHAT_LIVE === "1";
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEST_TIMEOUT = 30_000;

const CHAT_URL = `${APP_URL}/api/ai/chat`;
const BODY = JSON.stringify({ messages: [{ role: "user", content: "ping" }] });

describe.skipIf(!RUN)("AI chat route E2E (/api/ai/chat)", () => {
  let userId: string | null = null;
  let accessToken: string | null = null;

  beforeAll(async () => {
    const res = await fetch(APP_URL, { method: "HEAD" });
    if (!res.ok && res.status !== 405) {
      throw new Error(`Dev server not reachable at ${APP_URL}. Run pnpm dev.`);
    }
    // Mint a real authenticated session for the authed cases.
    const admin = createAdminClient();
    const email = `ai-chat-${RUN_ID}@example.com`;
    const password = "Password123!";
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) {
      throw new Error(`createUser failed: ${created.error?.message ?? "no user"}`);
    }
    userId = created.data.user.id;
    const userClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signin = await userClient.auth.signInWithPassword({ email, password });
    accessToken = signin.data.session?.access_token ?? null;
  });

  afterAll(async () => {
    if (userId) {
      await createAdminClient()
        .auth.admin.deleteUser(userId)
        .catch(() => undefined);
    }
  });

  it(
    "rejects an unauthenticated POST with 401",
    async () => {
      const res = await fetch(CHAT_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: BODY,
      });
      expect(res.status).toBe(401);
    },
    TEST_TIMEOUT,
  );

  it.skipIf(HAS_MODEL_KEY)(
    "degrades to 503 when authenticated but no model key is configured",
    async () => {
      expect(accessToken).toBeTruthy();
      const res = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${accessToken}`,
        },
        body: BODY,
      });
      expect(res.status).toBe(503);
    },
    TEST_TIMEOUT,
  );

  it.skipIf(!RUN_LIVE || !HAS_MODEL_KEY)(
    "streams a response for an authenticated request with a model key (AI_CHAT_LIVE=1)",
    async () => {
      expect(accessToken).toBeTruthy();
      const res = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${accessToken}`,
        },
        body: BODY,
      });
      expect(res.ok).toBe(true);
      const text = await res.text();
      expect(text.length).toBeGreaterThan(0);
    },
    TEST_TIMEOUT,
  );
});
