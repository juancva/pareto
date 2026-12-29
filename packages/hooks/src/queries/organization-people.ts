import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import { ORG_ROLES } from "@repo/types/auth";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { organizationKeys } from "./organizations";
import { offsetPageOf } from "./page-schemas";

const memberSchema = z.object({
  id: z.string(),
  email: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  org_role: z.enum(ORG_ROLES),
  is_active: z.boolean(),
});

const memberPageSchema = offsetPageOf(memberSchema);

function toOrganizationMember(raw: z.infer<typeof memberSchema>, client: DbClient) {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url
      ? getPublicStorageUrl(client, STORAGE_BUCKETS.AVATARS, raw.avatar_url)
      : null,
    orgRole: raw.org_role,
    isActive: raw.is_active,
  };
}

export type OrganizationMember = ReturnType<typeof toOrganizationMember>;

export interface OrganizationMembersParams {
  page: number;
  pageSize: number;
  search: string;
}

export function organizationMembersQueryOptions(
  client: DbClient,
  organizationId: string,
  { page, pageSize, search }: OrganizationMembersParams,
) {
  return liveQueryOptions(client, {
    read: "get_organization_members",
    args: { p_org_id: organizationId, p_page: page, p_page_size: pageSize, p_search: search },
    queryKey: organizationKeys.members(organizationId, { page, pageSize, search }),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply) => {
      const members = parseReply(memberPageSchema, reply, "get_organization_members");
      return {
        members: members.data.map((row) => toOrganizationMember(row, client)),
        total: members.total,
        totalPages: members.total_pages,
      };
    },
  });
}

const invitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  org_role: z.enum(ORG_ROLES),
  expires_at: z.string(),
  is_usable: z.boolean(),
});

function toPendingInvitation(raw: z.infer<typeof invitationSchema>) {
  return {
    id: raw.id,
    email: raw.email,
    orgRole: raw.org_role,
    expiresAt: raw.expires_at,
    isUsable: raw.is_usable,
  };
}

export type PendingInvitation = ReturnType<typeof toPendingInvitation>;

export function organizationInvitationsQueryOptions(client: DbClient, organizationId: string) {
  return liveQueryOptions(client, {
    read: "get_organization_invitations",
    args: { p_org_id: organizationId },
    queryKey: organizationKeys.invitations(organizationId),
    staleTime: CACHE_TIERS.FRESH,
    toData: (reply) =>
      parseReply(z.array(invitationSchema), reply, "get_organization_invitations").map(
        toPendingInvitation,
      ),
  });
}
