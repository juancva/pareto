"use server";

import { headers } from "next/headers";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { recordShownConsent } from "@/lib/auth/record-consent";

export async function recordConsent(shownVersions: unknown) {
  return withAction("auth.record_consent", { guard: "active" }, async ({ profile }) => {
    const failure = await recordShownConsent({
      source: "action.auth.record_consent",
      shownVersions: typeof shownVersions === "string" ? shownVersions : undefined,
      userId: profile.id,
      requestHeaders: await headers(),
    });
    return failure && actionFail(failure);
  });
}

export async function closeOtherSessions() {
  return withAction("auth.close_other_sessions", {}, async ({ supabase }) => {
    const { error } = await supabase.auth.signOut({ scope: "others" });
    if (error) {
      throw new Error(`Other sessions stayed open after an email change: ${error.message}`);
    }
    return null;
  });
}
