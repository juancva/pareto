import type { SupabaseClient } from "@supabase/supabase-js";

export async function countRecordedSignups(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin
    .from("audit_logs")
    .select("id")
    .eq("actor_id", userId)
    .eq("action", "user.signed_up");
  if (error) throw new Error(`could not read the audit log: ${error.message}`);
  return data.length;
}
