/**
 * OAuth callback fixture (Case 3, option A2 per ADR-0021 amendment 2026-05-19).
 *
 * Provisions a real Supabase session for the E2E suite without depending on
 * the Google OAuth round trip:
 *
 *   1. `auth.admin.createUser({ email_confirm: true })` via service-role
 *   2. `signInWithPassword` to mint a real GoTrue-signed access + refresh JWT
 *   3. Serialise the Session into the @supabase/ssr cookie shape
 *      (`base64-<base64url(JSON.stringify(session))>`, chunked at 3180 chars
 *      with `.0`, `.1`, ... suffixes per chunk)
 *   4. Return the chunks so the test installs them via `agent-browser cookies
 *      set` BEFORE navigating to a protected route
 *
 * The proxy (`apps/web/lib/supabase/proxy.ts`) reads these cookies the same
 * way it would after a successful real `/callback` PKCE exchange, so the
 * full post-`/callback` chain is exercised: cookies present -> getClaims()
 * resolves -> dashboard renders.
 *
 * Gitignored at the .json/.cookies layer (runtime artifacts only). THIS
 * helper file IS checked in: anyone running `E2E=1 pnpm test:e2e` against a
 * fresh local Supabase gets it for free, no per-developer bootstrap.
 *
 * Honest scope limitation: this fixture does NOT exercise
 * `exchangeCodeForSession(code) -> success` (the positive PKCE branch is only
 * reachable via a real OAuth provider). Unit coverage in
 * `tests/unit/auth/callback-route.test.ts` covers that branch with mocks.
 * Together, the two layers close the gap BUG-005 was filed against:
 * "is the full chain wired correctly?"
 *
 * @see docs/qa/2026-05-19-oauth-callback-e2e-spec.md
 * @see docs/decisions/0021-qa-tool-hierarchy.md (Amendments)
 */

import { createClient, type Session } from "@supabase/supabase-js";
import { MAX_CHUNK_SIZE, createChunks } from "@supabase/ssr";

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";

// Local Supabase publishable (anon) key. Stable across `supabase start` runs
// unless the local project changes its anon JWT. Mirrors the default used by
// `tests/integration/rls/multi-user-rls.integration.test.ts` so both suites
// stay in lockstep when the local key rotates.
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

// Local Supabase service-role key. Required for admin.createUser (bypasses
// signup throttling and email confirmation). Default is the well-known local
// key emitted by `supabase start`; override SUPABASE_SERVICE_ROLE_KEY for any
// non-local target.
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const FIXTURE_PASSWORD = "Ab12345678.";
const BASE64_PREFIX = "base64-";

export interface CookieChunk {
  name: string;
  value: string;
  domain: string;
}

export interface FixtureHandle {
  /** Provisioned user id (for assertions or debugging; not required by tests). */
  userId: string;
  /** Cookies to install via `agent-browser cookies set` BEFORE navigating. */
  cookies: CookieChunk[];
  /** Cookie storage key (`sb-127-auth-token` on local). */
  cookieName: string;
  /** Best-effort: delete the provisioned auth user. Safe to call from `finally`. */
  cleanup: () => Promise<void>;
}

export interface FixtureOptions {
  /** Cookie domain. Default: `localhost` (matches `APP_URL=http://localhost:3000`). */
  domain?: string;
  /**
   * App role to bake into the minted JWT. Set BEFORE `signInWithPassword` so
   * the custom access token hook (ADR-0129) reads it from `profiles.app_role`
   * at issuance. Promoting AFTER minting leaves a stale non-admin claim that
   * the proxy edge-gate bounces, so admin flows MUST promote here, not later.
   * Default: leave the trigger-assigned role untouched (non-admin).
   */
  appRole?: "admin" | "standard";
}

/**
 * Derive the SSR cookie storage key the same way @supabase/supabase-js does
 * (`sb-${hostname.split('.')[0]}-auth-token`). For `http://127.0.0.1:54321`
 * the result is `sb-127-auth-token`, which is the name the proxy looks up.
 */
function deriveCookieName(supabaseUrl: string): string {
  const url = new URL(supabaseUrl);
  return `sb-${url.hostname.split(".")[0]}-auth-token`;
}

/** Browser-safe base64url encoder for the session JSON payload. */
function base64UrlEncode(value: string): string {
  return Buffer.from(value, "utf-8").toString("base64url");
}

/**
 * Provision a real Supabase session via service-role + signInWithPassword,
 * serialise it into the @supabase/ssr cookie shape, and return the chunks
 * the test should install. Caller MUST invoke `cleanup()` in a `finally`
 * to delete the auth user even if the assertions fail.
 */
export async function provisionOAuthFixture(opts: FixtureOptions = {}): Promise<FixtureHandle> {
  const domain = opts.domain ?? "localhost";
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Unique per-run suffix so re-running against the same DB does not collide
  // on the unique email constraint in `auth.users`.
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `oauth-fixture-${runId}@example.com`;

  const createRes = await admin.auth.admin.createUser({
    email,
    password: FIXTURE_PASSWORD,
    email_confirm: true,
  });
  if (createRes.error || !createRes.data.user) {
    throw new Error(
      `admin.createUser failed for ${email}: ${createRes.error?.message ?? "no user returned"}`,
    );
  }
  const userId = createRes.data.user.id;

  const cleanup = async () => {
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
  };

  try {
    // Promote BEFORE minting the session: the access token hook (ADR-0129)
    // reads profiles.app_role at issuance, so the role must be set first or
    // the JWT carries a stale non-admin claim that the proxy edge-gate bounces.
    if (opts.appRole) {
      const { error: roleError } = await admin
        .from("profiles")
        .update({ app_role: opts.appRole })
        .eq("id", userId);
      if (roleError) {
        throw new Error(`set app_role=${opts.appRole} failed for ${email}: ${roleError.message}`);
      }
    }

    const userClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signin = await userClient.auth.signInWithPassword({ email, password: FIXTURE_PASSWORD });
    if (signin.error || !signin.data.session) {
      throw new Error(
        `signInWithPassword failed for ${email}: ${signin.error?.message ?? "no session"}`,
      );
    }

    const session: Session = signin.data.session;
    const cookieName = deriveCookieName(SUPABASE_URL);

    // @supabase/ssr writes the session as `JSON.stringify(value)` to its
    // internal storage, then prefixes with `base64-` and base64url-encodes.
    // `setItemAsync` in auth-js calls `storage.setItem(key, JSON.stringify(session))`,
    // so the cookie value is `base64-<base64url(JSON.stringify(session))>`.
    const serialisedSession = JSON.stringify(session);
    const encoded = BASE64_PREFIX + base64UrlEncode(serialisedSession);

    // Use the upstream chunker for byte-exact parity with what the proxy
    // expects on read. If the encoded payload fits in MAX_CHUNK_SIZE,
    // createChunks returns a single entry named exactly `cookieName`; if not,
    // it returns `<cookieName>.0`, `<cookieName>.1`, ... chunks.
    const chunks = createChunks(cookieName, encoded, MAX_CHUNK_SIZE);
    const cookies: CookieChunk[] = chunks.map(({ name, value }) => ({ name, value, domain }));

    return { userId, cookies, cookieName, cleanup };
  } catch (err) {
    // Bail out cleanly: tear down the user we created before re-raising.
    await cleanup();
    throw err;
  }
}
