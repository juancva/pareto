import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import { ORG_ROLES, type OrgRole } from "@repo/types/auth";

import { organizationKeys } from "../query-keys/organizations";
import { CACHE_TIERS } from "../query-config";
import { offsetPageOf } from "./page-schemas";

const memberPageSchema = offsetPageOf(
  z.object({
    id: z.string(),
    email: z.string(),
    first_name: z.string().nullable(),
    last_name: z.string().nullable(),
    avatar_url: z.string().nullable(),
    org_role: z.enum(ORG_ROLES),
  }),
);

export interface OrganizationMember {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  orgRole: OrgRole;
}

export interface OrganizationMembersParams {
  page: number;
  pageSize: number;
  search: string;
}

export function organizationMembersQueryOptions(
  client: ParetoClient,
  organizationId: string,
  { page, pageSize, search }: OrganizationMembersParams,
) {
  return queryOptions({
    queryKey: organizationKeys.members(organizationId, { page, pageSize, search }),
    staleTime: CACHE_TIERS.REALTIME,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await client.rpc("get_organization_members", {
        p_org_id: organizationId,
        p_page: page,
        p_page_size: pageSize,
        p_search: search,
      });
      if (error) throw toAppError(error);
      const reply = parseReply(memberPageSchema, data, "get_organization_members");
      return {
        members: reply.data.map((row): OrganizationMember => ({
          id: row.id,
          email: row.email,
          firstName: row.first_name,
          lastName: row.last_name,
          avatarUrl:
            row.avatar_url && getPublicStorageUrl(client, STORAGE_BUCKETS.AVATARS, row.avatar_url),
          orgRole: row.org_role,
        })),
        total: reply.total,
        totalPages: reply.total_pages,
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

export function organizationInvitationsQueryOptions(client: ParetoClient, organizationId: string) {
  return queryOptions({
    queryKey: organizationKeys.invitations(organizationId),
    staleTime: CACHE_TIERS.REALTIME,
    queryFn: async (): Promise<PendingInvitation[]> => {
      const { data, error } = await client.rpc("get_organization_invitations", {
        p_org_id: organizationId,
      });
      if (error) throw toAppError(error);
      return parseReply(z.array(invitationSchema), data, "get_organization_invitations").map(
        ({ id, email, org_role, expires_at, is_usable }) => ({
          id,
          email,
          orgRole: org_role,
          expiresAt: expires_at,
          isUsable: is_usable,
        }),
      );
    },
  });
}
