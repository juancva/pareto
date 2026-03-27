import { createClient } from "@/lib/supabase/client";

export async function performLogout(): Promise<void> {
  const supabase = createClient();
  await supabase.auth.signOut();
}
