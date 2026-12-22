import { createClient } from "@repo/db";

let inFlightLogout: Promise<void> | null = null;

export function performLogout(): Promise<void> {
  if (inFlightLogout) return inFlightLogout;

  const request = (async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        keepalive: true,
      });
    } catch {}
    try {
      await createClient().auth.signOut({ scope: "local" });
    } catch {}
  })();

  inFlightLogout = request;
  void request.finally(() => {
    inFlightLogout = null;
  });

  return request;
}
