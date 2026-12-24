"use server";

import { headers } from "next/headers";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { recordShownConsent } from "@/lib/auth/record-consent";
import { logError } from "@/lib/logging";

export async function recordConsent(shownVersions: unknown) {
  return withAction("auth.record_consent", { guard: "active" }, async ({ user }) => {
    const failure = await recordShownConsent({
      source: "action.auth.record_consent",
      shownVersions: typeof shownVersions === "string" ? shownVersions : undefined,
      userId: user.id,
      requestHeaders: await headers(),
    });
    return failure && actionFail(failure);
  });
}

export async function closeOtherSessions() {
  return withAction("auth.close_other_sessions", {}, async ({ user, supabase }) => {
    const { error } = await supabase.auth.signOut({ scope: "others" });
    if (!error) return null;
    void logError(
      "action.auth.close_other_sessions",
      `Other sessions stayed open after an email change: ${error.message}`,
      { userId: user.id },
      { alert: true },
    );
    return actionFail("unexpected");
  });
}
