import { createClient } from "@repo/db";
import { reportFailure } from "@/lib/errors/report-failure";
import { reportError } from "@/lib/observability";

let inFlightLogout: Promise<void> | null = null;

async function endSessionOnServer(): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
    keepalive: true,
  });
  if (!response.ok) throw new Error(`The logout route answered ${response.status}`);
}

async function endSession(): Promise<void> {
  await endSessionOnServer().catch((error: unknown) => reportError(error, { source: "logout" }));
  try {
    const { error } = await createClient().auth.signOut({ scope: "local" });
    if (error) throw error;
  } catch (error) {
    throw reportFailure("logout", error);
  }
}

export function performLogout(): Promise<void> {
  inFlightLogout ??= endSession().finally(() => {
    inFlightLogout = null;
  });
  return inFlightLogout;
}
