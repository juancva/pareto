import type { SupabaseClient } from "@supabase/supabase-js";

export async function countRecordedSignups(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin
    .from("audit_logs")
    .select("id")
    .eq("user_id", userId)
    .eq("action", "signup");
  if (error) throw new Error(`could not read the audit log: ${error.message}`);
  return data.length;
}
