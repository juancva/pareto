import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { WORKSPACE_ROLES } from "@repo/types/auth";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { workspaceKeys } from "./workspaces";
import { offsetPageOf } from "./page-schemas";
import { personSchema, toPerson } from "./person";

const memberSchema = personSchema.extend({
  email: z.string().nullable(),
  workspace_role: z.enum(WORKSPACE_ROLES),
});

const memberPageSchema = offsetPageOf(memberSchema);

function toWorkspaceMember(raw: z.infer<typeof memberSchema>, client: DbClient) {
  return {
    ...toPerson(raw, client),
    workspaceRole: raw.workspace_role,
  };
}

export type WorkspaceMember = ReturnType<typeof toWorkspaceMember>;

export interface WorkspaceMembersParams {
  page: number;
  pageSize: number;
  search: string;
}

export function workspaceMembersQueryOptions(
  client: DbClient,
  workspaceId: string,
  { page, pageSize, search }: WorkspaceMembersParams,
) {
  return liveQueryOptions(client, {
    read: "get_workspace_members",
    args: { p_workspace_id: workspaceId, p_page: page, p_page_size: pageSize, p_search: search },
    queryKey: workspaceKeys.members(workspaceId, { page, pageSize, search }),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply) => {
      const members = parseReply(memberPageSchema, reply, "get_workspace_members");
      return {
        members: members.data.map((row) => toWorkspaceMember(row, client)),
        total: members.total,
        totalPages: members.total_pages,
      };
    },
  });
}

const invitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  workspace_role: z.enum(WORKSPACE_ROLES),
  created_at: z.string(),
  expires_at: z.string(),
  is_usable: z.boolean(),
});

function toPendingInvitation(raw: z.infer<typeof invitationSchema>) {
  return {
    id: raw.id,
    email: raw.email,
    workspaceRole: raw.workspace_role,
    invitedAt: raw.created_at,
    expiresAt: raw.expires_at,
    isUsable: raw.is_usable,
  };
}

export type PendingInvitation = ReturnType<typeof toPendingInvitation>;

export function workspaceInvitationsQueryOptions(client: DbClient, workspaceId: string) {
  return liveQueryOptions(client, {
    read: "get_workspace_invitations",
    args: { p_workspace_id: workspaceId },
    queryKey: workspaceKeys.invitations(workspaceId),
    staleTime: CACHE_TIERS.FRESH,
    toData: (reply) =>
      parseReply(z.array(invitationSchema), reply, "get_workspace_invitations").map(
        toPendingInvitation,
      ),
  });
}
