import { createClient } from "@blueprint/db";
import { logError } from "@/lib/logging";

/** Best-effort logout. Swallows errors so callers always proceed to redirect.
 *  Failed revocations are logged so that an attacker re-using a stolen refresh
 *  token after a "logout" leaves a server-side trail (the cookie is gone but
 *  the token remains valid until expiry if signOut never reached the auth API). */
export async function performLogout(): Promise<void> {
  try {
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      void logError("auth.logout", "signOut returned error", { message: error.message });
    }
  } catch (err) {
    void logError("auth.logout", "signOut threw", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}
