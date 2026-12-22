import type { AuthEventAction } from "@/lib/audit/types";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { reportHiddenFailure } from "@/lib/errors/report-failure";

export async function reportAuthEvent(event: AuthEventAction): Promise<void> {
  try {
    await logAuthEvent(event);
  } catch (error) {
    reportHiddenFailure("auth-event", error, { event });
  }
}
