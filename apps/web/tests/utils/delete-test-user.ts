import type { SupabaseClient } from "@supabase/supabase-js";

export async function deleteTestUser(service: SupabaseClient, userId: string | null | undefined) {
  if (!userId) return;
  const { error } = await service.auth.admin.deleteUser(userId);
  if (error) throw new Error(`could not delete test user ${userId}: ${error.message}`);
}

export async function deleteTestColleagues(
  service: SupabaseClient,
  userIds: (string | undefined)[],
) {
  const ids = userIds.filter((id) => id !== undefined);
  const { error } = await service
    .from("organization_members")
    .update({ org_role: "owner" })
    .in("user_id", ids);
  if (error) throw new Error(`could not free the test organization: ${error.message}`);
  for (const id of ids) await deleteTestUser(service, id);
}
