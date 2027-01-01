import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { APP_ROLES, WORKSPACE_ROLES } from "@repo/types/auth";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";

export const workspaceKeys = {
  all: ["workspaces"] as const,
  mine: () => [...workspaceKeys.all, "mine"] as const,
  myInvitation: (code: string) => [...workspaceKeys.all, "my-invitation", code] as const,
  one: (id: string) => [...workspaceKeys.all, id] as const,
  members: (id: string, filters: object) => [...workspaceKeys.one(id), "members", filters] as const,
  invitations: (id: string) => [...workspaceKeys.one(id), "invitations"] as const,
};

const myWorkspaceSchema = z.object({
  id: z.string(),
  public_id: z.string(),
  name: z.string(),
  updated_at: z.string(),
  workspace_role: z.enum(WORKSPACE_ROLES),
});

function toMyWorkspace(raw: z.infer<typeof myWorkspaceSchema>) {
  return {
    id: raw.id,
    publicId: raw.public_id,
    name: raw.name,
    updatedAt: raw.updated_at,
    workspaceRole: raw.workspace_role,
  };
}

export type MyWorkspace = ReturnType<typeof toMyWorkspace>;

export const renamedWorkspaceSchema = z
  .object({ id: z.string(), name: z.string(), updated_at: z.string() })
  .transform(({ id, name, updated_at }) => ({ id, name, updatedAt: updated_at }));

export function myWorkspacesQueryOptions(
  client: DbClient,
  { enabled }: { enabled?: boolean } = {},
) {
  return liveQueryOptions(client, {
    read: "get_my_workspaces",
    enabled,
    queryKey: workspaceKeys.mine(),
    staleTime: CACHE_TIERS.FRESH,
    toData: (reply) =>
      parseReply(z.array(myWorkspaceSchema), reply, "get_my_workspaces").map(toMyWorkspace),
  });
}

const myInvitationSchema = z.union([
  z
    .object({
      workspace_name: z.string(),
      workspace_role: z.enum(WORKSPACE_ROLES),
      invited_by: z.string(),
      expires_at: z.string(),
    })
    .transform(({ workspace_name, workspace_role, invited_by, expires_at }) => ({
      kind: "workspace" as const,
      workspaceName: workspace_name,
      workspaceRole: workspace_role,
      invitedBy: invited_by,
      expiresAt: expires_at,
    })),
  z
    .object({ app_role: z.enum(APP_ROLES), invited_by: z.string(), expires_at: z.string() })
    .transform(({ app_role, invited_by, expires_at }) => ({
      kind: "app" as const,
      appRole: app_role,
      invitedBy: invited_by,
      expiresAt: expires_at,
    })),
]);

export type MyInvitation = z.infer<typeof myInvitationSchema>;

export type InvitationReading =
  { invitation: MyInvitation } | { refusal: "invitation_closed" | "invitation_for_another" };

export function myInvitationQueryOptions(
  client: DbClient,
  code: string,
  { enabled }: { enabled?: boolean } = {},
) {
  return liveQueryOptions(client, {
    read: "get_my_invitation",
    args: { p_code: code },
    enabled,
    queryKey: workspaceKeys.myInvitation(code),
    staleTime: CACHE_TIERS.FRESH,
    toData: (reply): InvitationReading => ({
      invitation: parseReply(myInvitationSchema, reply, "get_my_invitation"),
    }),
    toDataWhenRefused: ({ code: refusal }) =>
      refusal === "invitation_closed" || refusal === "invitation_for_another"
        ? { refusal }
        : undefined,
  });
}
