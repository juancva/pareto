import type { SupabaseClient } from "@supabase/supabase-js";

type OrgRole = "owner" | "admin" | "member";

export async function ownOrganizationId(service: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await service
    .from("organization_members")
    .select("organization_id, organizations!inner(created_by)")
    .eq("user_id", userId)
    .eq("organizations.created_by", userId)
    .is("deleted_at", null)
    .single();
  if (error) throw new Error(`organization lookup failed: ${error.message}`);
  return data.organization_id;
}

export async function setMembership(
  service: SupabaseClient,
  organizationId: string,
  userId: string,
  orgRole: OrgRole,
) {
  const updated = await service
    .from("organization_members")
    .update({ org_role: orgRole })
    .match({ organization_id: organizationId, user_id: userId })
    .is("deleted_at", null)
    .select("id");
  if (updated.error) throw new Error(`membership update failed: ${updated.error.message}`);
  if (updated.data.length > 0) return;
  const { error } = await service
    .from("organization_members")
    .insert({ organization_id: organizationId, user_id: userId, org_role: orgRole });
  if (error) throw new Error(`membership insert failed: ${error.message}`);
}

export async function orgRoleOf(service: SupabaseClient, organizationId: string, userId: string) {
  const { data, error } = await service
    .from("organization_members")
    .select("org_role")
    .match({ organization_id: organizationId, user_id: userId })
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`org role lookup failed: ${error.message}`);
  return data?.org_role ?? null;
}
