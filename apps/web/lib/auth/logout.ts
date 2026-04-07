import { createClient } from "@/lib/supabase/client";

/** Best-effort logout. Swallows errors so callers always proceed to redirect. */
export async function performLogout(): Promise<void> {
  try {
    const supabase = createClient();
    await supabase.auth.signOut();
  } catch {
    // Logout is best-effort; the session is cleared server-side on expiry regardless.
  }
}
