"use server";

import { headers } from "next/headers";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { recordShownConsent } from "@/lib/auth/record-consent";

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
