import "server-only";

import type { Session } from "@supabase/supabase-js";
import { errorDetail } from "@repo/db/errors";
import { readOAuthClaims } from "@/lib/auth/read-oauth-claims";
import { recordShownConsent } from "@/lib/auth/record-consent";
import { requestWelcomeEmail } from "@/lib/auth/request-welcome-email";
import { logError } from "@/lib/logging";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const LONGEST_WAY_BACK_FROM_A_PROVIDER_MS = 5 * 60_000;

interface CompleteSignupParams {
  flags: URLSearchParams;
  requestHeaders: Headers;
  supabase: ServerClient;
  session: Session | null;
  source: "auth/callback" | "auth/confirm";
}

async function openedAccountWithProvider(
  supabase: ServerClient,
  session: Session,
): Promise<boolean> {
  const claims = await readOAuthClaims(supabase);
  if (!claims) return false;
  const accountAge = claims.iat * 1000 - Date.parse(session.user.created_at);
  return accountAge < LONGEST_WAY_BACK_FROM_A_PROVIDER_MS;
}

export async function completeSignup({
  flags,
  requestHeaders,
  supabase,
  session,
  source,
}: CompleteSignupParams): Promise<void> {
  const hasWelcomeFlag = flags.get("welcome") === "1";
  const cameThroughConfirm = source === "auth/confirm";
  if (cameThroughConfirm || hasWelcomeFlag) {
    const shownVersions = (cameThroughConfirm && flags.get("consent")) || undefined;
    await recordShownConsent({ source, shownVersions, userId: session?.user.id, requestHeaders });
  }
  if (!session?.access_token) return;

  try {
    const isNew =
      hasWelcomeFlag ||
      (!cameThroughConfirm && (await openedAccountWithProvider(supabase, session)));
    if (!isNew) return;
    const { error } = await requestWelcomeEmail(supabase);
    if (error) throw error;
  } catch (error) {
    void logError(
      source,
      "The welcome email was not sent",
      { error: errorDetail(error).message },
      { alert: true },
    );
  }
}
