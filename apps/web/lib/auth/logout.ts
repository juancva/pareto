import { createClient } from "@repo/db";
import { reportError } from "@/lib/observability";

const reportLogoutError = (error: unknown) => reportError(error, { source: "logout" });

let inFlightLogout: Promise<void> | null = null;

export function performLogout(): Promise<void> {
  if (inFlightLogout) return inFlightLogout;

  const request = (async () => {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        keepalive: true,
      });
      if (!response.ok) throw new Error(`The logout route answered ${response.status}`);
    } catch (error) {
      reportLogoutError(error);
    }
    try {
      const { error } = await createClient().auth.signOut({ scope: "local" });
      if (error) throw error;
    } catch (error) {
      reportLogoutError(error);
    }
  })();

  inFlightLogout = request;
  void request.finally(() => {
    inFlightLogout = null;
  });

  return request;
}
