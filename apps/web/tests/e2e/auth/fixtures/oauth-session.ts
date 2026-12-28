import { createClient, type Session } from "@supabase/supabase-js";
import { MAX_CHUNK_SIZE, createChunks } from "@supabase/ssr";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { suiteAddress } from "../../../utils/suite-address";

const SUPABASE_URL = suiteAddress("SUPABASE_URL");

const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const FIXTURE_PASSWORD = "Password123!";
const BASE64_PREFIX = "base64-";

export interface CookieChunk {
  name: string;
  value: string;
  domain: string;
}

export interface FixtureHandle {
  userId: string;
  cookies: CookieChunk[];
  cookieName: string;
  cleanup: () => Promise<void>;
}

export interface FixtureOptions {
  domain?: string;
  appRole?: "admin" | "standard";
}

function deriveCookieName(supabaseUrl: string): string {
  const url = new URL(supabaseUrl);
  return `sb-${url.hostname.split(".")[0]}-auth-token`;
}

function base64UrlEncode(value: string): string {
  return Buffer.from(value, "utf-8").toString("base64url");
}

export async function provisionOAuthFixture(opts: FixtureOptions = {}): Promise<FixtureHandle> {
  const domain = opts.domain ?? "localhost";
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `oauth-fixture-${runId}@example.test`;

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
    await deleteTestUser(admin, userId);
  };

  try {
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

    const serialisedSession = JSON.stringify(session);
    const encoded = BASE64_PREFIX + base64UrlEncode(serialisedSession);

    const chunks = createChunks(cookieName, encoded, MAX_CHUNK_SIZE);
    const cookies: CookieChunk[] = chunks.map(({ name, value }) => ({ name, value, domain }));

    return { userId, cookies, cookieName, cleanup };
  } catch (err) {
    await cleanup();
    throw err;
  }
}
