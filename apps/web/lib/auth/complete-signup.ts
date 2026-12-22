import "server-only";

import type { Session } from "@supabase/supabase-js";
import { recordShownConsent, reportLostConsent } from "@/lib/auth/record-consent";
import { requestWelcomeEmail } from "@/lib/auth/request-welcome-email";
import { logError } from "@/lib/logging";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

interface CompleteSignupParams {
  flags: URLSearchParams;
  requestHeaders: Headers;
  supabase: ServerClient;
  session: Session | null;
  source: "auth/callback" | "auth/confirm";
}

export async function completeSignup({
  flags,
  requestHeaders,
  supabase,
  session,
  source,
}: CompleteSignupParams): Promise<void> {
  const shownVersions = flags.get("consent");
  if (shownVersions && source === "auth/callback") {
    reportLostConsent(source, { versionsFromUrl: shownVersions.slice(0, 50) });
  } else if (shownVersions) {
    await recordShownConsent({ source, shownVersions, userId: session?.user.id, requestHeaders });
  }

  if (flags.get("welcome") === "1" && session?.access_token) {
    const { error } = await requestWelcomeEmail(supabase);
    if (error) {
      void logError(
        source,
        "The welcome email was not sent",
        { error: error.message },
        { alert: true },
      );
    }
  }
}
