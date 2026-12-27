"use server";

import { actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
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
