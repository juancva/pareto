import type { SupabaseClient } from "@supabase/supabase-js";

export async function deleteTestUser(service: SupabaseClient, userId: string | null | undefined) {
  if (!userId) return;
  const { error } = await service.auth.admin.deleteUser(userId);
  if (error) throw new Error(`could not delete test user ${userId}: ${error.message}`);
}
