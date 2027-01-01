import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { WorkspaceRole } from "@repo/types/auth";

export async function ownWorkspaceId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.rpc("open_my_workspace");
  if (error || !data) throw new Error(`first visit failed: ${error?.message}`);
  const found = await client.rpc("find_my_workspace", { p_public_id: data });
  if (found.error) throw new Error(`own workspace not found: ${found.error.message}`);
  return z.object({ id: z.string() }).parse(found.data).id;
}

export async function workspaceIdsOf(client: SupabaseClient): Promise<string[]> {
  const { data, error } = await client.rpc("get_my_workspaces");
  if (error) throw new Error(`own workspaces not found: ${error.message}`);
  return z
    .array(z.object({ id: z.string() }))
    .parse(data)
    .map(({ id }) => id);
}

export async function publicIdOf(
  service: SupabaseClient,
  table: "profiles" | "workspaces",
  id: string,
): Promise<string> {
  const { data, error } = await service.from(table).select("public_id").eq("id", id).single();
  if (error) throw new Error(`public ID lookup failed: ${error.message}`);
  return data.public_id;
}

export async function setMembership(
  service: SupabaseClient,
  workspaceId: string,
  userId: string,
  workspaceRole: WorkspaceRole,
) {
  const updated = await service
    .from("workspace_members")
    .update({ workspace_role: workspaceRole })
    .match({ workspace_id: workspaceId, user_id: userId })
    .is("deleted_at", null)
    .select("id");
  if (updated.error) throw new Error(`membership update failed: ${updated.error.message}`);
  if (updated.data.length > 0) return;
  const { error } = await service
    .from("workspace_members")
    .insert({ workspace_id: workspaceId, user_id: userId, workspace_role: workspaceRole });
  if (error) throw new Error(`membership insert failed: ${error.message}`);
}

export async function createWorkspace(service: SupabaseClient, name: string): Promise<string> {
  const id = randomUUID();
  const { error } = await service.from("workspaces").insert({ id, name });
  if (error) throw new Error(`workspace fixture failed: ${error.message}`);
  return id;
}

export async function workspaceRoleOf(
  service: SupabaseClient,
  workspaceId: string,
  userId: string,
) {
  const { data, error } = await service
    .from("workspace_members")
    .select("workspace_role")
    .match({ workspace_id: workspaceId, user_id: userId })
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`workspace role lookup failed: ${error.message}`);
  return data?.workspace_role ?? null;
}
