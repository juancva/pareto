import "server-only";

import type { Session } from "@supabase/supabase-js";
import { errorDetail } from "@repo/db/errors";
import { readOAuthClaims } from "@/lib/auth/read-oauth-claims";
import { requestWelcomeEmail } from "@/lib/auth/request-welcome-email";
import { logError } from "@/lib/logging";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const LONGEST_WAY_BACK_FROM_A_PROVIDER_MS = 5 * 60_000;

async function openedAccountWithProvider(
  supabase: ServerClient,
  session: Session,
): Promise<boolean> {
  const claims = await readOAuthClaims(supabase);
  if (!claims) return false;
  const accountAge = claims.iat * 1000 - Date.parse(session.user.created_at);
  return accountAge < LONGEST_WAY_BACK_FROM_A_PROVIDER_MS;
}

export async function welcomeProviderAccount(
  supabase: ServerClient,
  session: Session | null,
): Promise<void> {
  if (!session?.access_token) return;

  try {
    if (!(await openedAccountWithProvider(supabase, session))) return;
    const { error } = await requestWelcomeEmail(supabase);
    if (error) throw error;
  } catch (error) {
    void logError(
      "auth/callback",
      "The welcome email was not sent",
      { error: errorDetail(error).message },
      { alert: true },
    );
  }
}
