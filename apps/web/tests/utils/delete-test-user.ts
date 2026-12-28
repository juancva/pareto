import type { SupabaseClient } from "@supabase/supabase-js";

async function deleteLogin(service: SupabaseClient, userId: string) {
  const { error } = await service.auth.admin.deleteUser(userId);
  if (error && error.code !== "user_not_found")
    throw new Error(`could not delete test user ${userId}: ${error.message}`);
}

export async function deleteTestUser(service: SupabaseClient, userId: string | null | undefined) {
  if (!userId) return;
  const { error: profileError } = await service.from("profiles").delete().eq("id", userId);
  if (profileError)
    throw new Error(`could not close test account ${userId}: ${profileError.message}`);
  await deleteLogin(service, userId);
}

export async function deleteTestColleagues(
  service: SupabaseClient,
  userIds: (string | undefined)[],
) {
  const ids = userIds.filter((id) => id !== undefined);
  const { error } = await service
    .from("organization_members")
    .update({ deleted_at: new Date().toISOString() })
    .in("user_id", ids)
    .is("deleted_at", null);
  if (error) throw new Error(`could not free the test organization: ${error.message}`);
  const closed = await service.from("profiles").delete().in("id", ids);
  if (closed.error) throw new Error(`could not close test accounts: ${closed.error.message}`);
  await Promise.all(ids.map((id) => deleteLogin(service, id)));
}
