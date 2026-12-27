import { unwrapAction } from "@/lib/actions/types";
import { recordConsent } from "@/lib/auth/server-actions";
import { reportFailure } from "@/lib/errors/report-failure";

export async function sendSignupConsent(shownVersions: string | null): Promise<void> {
  try {
    unwrapAction(await recordConsent(shownVersions));
  } catch (error) {
    reportFailure("sign-up.consent", error);
  }
}
