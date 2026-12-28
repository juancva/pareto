import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import { ORG_ROLES, type OrgRole } from "@repo/types/auth";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { organizationKeys } from "./organizations";
import { offsetPageOf } from "./page-schemas";

const memberPageSchema = offsetPageOf(
  z.object({
    id: z.string(),
    email: z.string(),
    first_name: z.string().nullable(),
    last_name: z.string().nullable(),
    avatar_url: z.string().nullable(),
    org_role: z.enum(ORG_ROLES),
    is_active: z.boolean(),
  }),
);

export interface OrganizationMember {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  orgRole: OrgRole;
  isActive: boolean;
}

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
        members: members.data.map((row): OrganizationMember => ({
          id: row.id,
          email: row.email,
          firstName: row.first_name,
          lastName: row.last_name,
          avatarUrl:
            row.avatar_url && getPublicStorageUrl(client, STORAGE_BUCKETS.AVATARS, row.avatar_url),
          orgRole: row.org_role,
          isActive: row.is_active,
        })),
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

export interface PendingInvitation {
  id: string;
  email: string;
  orgRole: OrgRole;
  expiresAt: string;
  isUsable: boolean;
}

export function organizationInvitationsQueryOptions(client: DbClient, organizationId: string) {
  return liveQueryOptions(client, {
    read: "get_organization_invitations",
    args: { p_org_id: organizationId },
    queryKey: organizationKeys.invitations(organizationId),
    staleTime: CACHE_TIERS.FRESH,
    toData: (reply): PendingInvitation[] =>
      parseReply(z.array(invitationSchema), reply, "get_organization_invitations").map(
        ({ id, email, org_role, expires_at, is_usable }) => ({
          id,
          email,
          orgRole: org_role,
          expiresAt: expires_at,
          isUsable: is_usable,
        }),
      ),
  });
}
