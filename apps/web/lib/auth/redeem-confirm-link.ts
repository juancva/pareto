import { createClient } from "@repo/db";
import type { AppErrorCode } from "@repo/db/errors";
import type { ConfirmLink } from "@/lib/auth/confirm-link";
import { resolveDestination } from "@/lib/auth/resolve-destination";
import { unwrapAction } from "@/lib/actions/types";
import { closeOtherSessions } from "@/lib/auth/server-actions";
import { sendSignupConsent } from "@/lib/auth/send-signup-consent";
import { reportFailure, reportHiddenFailure } from "@/lib/errors/report-failure";

const REASON_BY_FAILURE: ReadonlyMap<AppErrorCode, string> = new Map<AppErrorCode, string>([
  ["rate_limited", "rate-limited"],
  ["network", "unavailable"],
  ["unavailable", "unavailable"],
]);

export type RedeemedLink = { destination: string } | { otherAddressPending: true };

export async function redeemConfirmLink(
  { tokenHash, type, next }: ConfirmLink,
  shownVersions: string | null,
): Promise<RedeemedLink> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    const { code } = reportFailure("confirm-link", error, { type });
    return { destination: `/error?reason=${REASON_BY_FAILURE.get(code) ?? "otp-failed"}` };
  }

  if (type === "recovery") {
    const page = next ?? "/update-password";
    const sep = page.includes("?") ? "&" : "?";
    return { destination: `${page}${sep}recovery=${data.user?.id ?? ""}` };
  }
  if (type === "email_change") {
    if (!data.session) return { otherAddressPending: true };
    await closeOtherSessions()
      .then(unwrapAction)
      .catch((stayedOpen: unknown) =>
        reportHiddenFailure("confirm-link.other-sessions", stayedOpen),
      );
  }
  if (type === "invite") await sendSignupConsent(shownVersions);

  const destination = await resolveDestination(supabase, next, (error) =>
    reportHiddenFailure("confirm-link.destination", error),
  );
  return { destination };
}
