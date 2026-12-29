import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { OrgRole } from "@repo/types/auth";

export async function ownOrganizationId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.rpc("open_my_organization");
  if (error || !data) throw new Error(`first visit failed: ${error?.message}`);
  const found = await client.rpc("find_my_organization", { p_public_id: data });
  if (found.error) throw new Error(`own organization not found: ${found.error.message}`);
  return z.object({ id: z.string() }).parse(found.data).id;
}

export async function organizationIdsOf(client: SupabaseClient): Promise<string[]> {
  const { data, error } = await client.rpc("get_my_organizations");
  if (error) throw new Error(`own organizations not found: ${error.message}`);
  return z
    .array(z.object({ id: z.string() }))
    .parse(data)
    .map(({ id }) => id);
}

export async function publicIdOf(
  service: SupabaseClient,
  table: "profiles" | "organizations",
  id: string,
): Promise<string> {
  const { data, error } = await service.from(table).select("public_id").eq("id", id).single();
  if (error) throw new Error(`public ID lookup failed: ${error.message}`);
  return data.public_id;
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
  const { error } = await service.from("organizations").insert({ id, name });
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
