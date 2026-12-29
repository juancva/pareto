"use server";

import { headers } from "next/headers";
import { withAction } from "@/lib/actions/with-action";
import { actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
import { requireActiveUserAction, requireAuthAction } from "@/lib/auth/action-guards";
import { recordShownConsent } from "@/lib/auth/record-consent";
import { failAction } from "@/lib/errors/fail-action";
import { readCurrentDocuments, versionsOf } from "@/lib/legal/published-documents";

export async function checkShownTerms(shownVersions: unknown): Promise<ActionResult> {
  try {
    const documents = await readCurrentDocuments();
    const current = documents && versionsOf(documents);
    return shownVersions === current ? actionOk(null) : actionFail("terms_changed");
  } catch (error) {
    return failAction("action.auth.check_shown_terms", error);
  }
}

export async function recordConsent(shownVersions: unknown) {
  return withAction(
    "auth.record_consent",
    () => requireActiveUserAction(),
    async ({ profile }) => {
      const failure = await recordShownConsent({
        source: "action.auth.record_consent",
        shownVersions: typeof shownVersions === "string" ? shownVersions : undefined,
        userId: profile.id,
        requestHeaders: await headers(),
      });
      return failure && actionFail(failure);
    },
  );
}

export async function closeOtherSessions() {
  return withAction("auth.close_other_sessions", requireAuthAction, async ({ supabase }) => {
    const { error } = await supabase.auth.signOut({ scope: "others" });
    if (error) {
      throw new Error(`Other sessions stayed open after an email change: ${error.message}`);
    }
    return null;
  });
}
