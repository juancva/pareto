import type { SupabaseClient } from "@supabase/supabase-js";
import type { WorkspaceRole } from "@repo/types/auth";
import { workspaceRoleOf } from "./memberships";

async function versionOf(service: SupabaseClient, table: "workspaces" | "profiles", id: string) {
  const { data, error } = await service.from(table).select("updated_at").eq("id", id).single();
  if (error) throw new Error(`version lookup failed: ${error.message}`);
  return data.updated_at;
}

export async function renameWorkspace(
  service: SupabaseClient,
  client: SupabaseClient,
  workspaceId: string,
  name: string,
) {
  return client.rpc("update_workspace_name", {
    p_workspace_id: workspaceId,
    p_name: name,
    p_expected_updated_at: await versionOf(service, "workspaces", workspaceId),
  });
}

export async function changeAppRole(
  service: SupabaseClient,
  client: SupabaseClient,
  userId: string,
  newRole: "admin" | "standard",
) {
  return client.rpc("update_user_app_role", {
    p_user_id: userId,
    p_new_role: newRole,
    p_expected_updated_at: await versionOf(service, "profiles", userId),
  });
}

interface MemberRoleChange {
  workspaceId: string;
  userId: string;
  newRole: string;
}

export async function changeMemberRole(
  service: SupabaseClient,
  client: SupabaseClient,
  { workspaceId, userId, newRole }: MemberRoleChange,
) {
  const seenRole: WorkspaceRole | null = await workspaceRoleOf(service, workspaceId, userId);
  return client.rpc("update_member_role", {
    p_workspace_id: workspaceId,
    p_user_id: userId,
    p_new_role: newRole,
    p_expected_role: seenRole ?? "member",
  });
}

export async function updateMyProfile(client: SupabaseClient, fields: Record<string, unknown>) {
  const { data, error } = await client.rpc("get_my_profile");
  if (error) throw new Error(`profile lookup failed: ${error.message}`);
  return client.rpc("update_my_profile", { ...fields, p_expected_updated_at: data.updated_at });
}
