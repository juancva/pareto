import { unwrapAction } from "@/lib/actions/types";
import { recordConsent } from "@/lib/auth/server-actions";
import { reportHiddenFailure } from "@/lib/errors/report-failure";

export async function sendSignupConsent(shownVersions: string | null): Promise<void> {
  try {
    unwrapAction(await recordConsent(shownVersions));
  } catch (error) {
    reportHiddenFailure("sign-up.consent", error);
  }
}
