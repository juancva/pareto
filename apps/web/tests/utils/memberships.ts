import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { OrgRole } from "@repo/types/auth";

export async function ownOrganizationId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.rpc("open_my_organization");
  if (error || !data) throw new Error(`first visit failed: ${error?.message}`);
  return data;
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

export async function createOrganization(service: SupabaseClient, name: string): Promise<string> {
  const id = randomUUID();
  const { error } = await service.from("organizations").insert({ id, name, slug: `test-${id}` });
  if (error) throw new Error(`organization fixture failed: ${error.message}`);
  return id;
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
