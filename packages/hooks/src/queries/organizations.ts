import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { ORG_ROLES, type OrgRole } from "@repo/types/auth";

import { organizationKeys } from "../query-keys/organizations";
import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";

export interface MyOrganization {
  id: string;
  publicId: string | null;
  name: string;
  updatedAt: string;
  orgRole: OrgRole;
}

const myOrganizationSchema = z.object({
  id: z.string(),
  public_id: z.string().nullable(),
  name: z.string(),
  updated_at: z.string(),
  org_role: z.enum(ORG_ROLES),
});

export function myOrganizationsQueryOptions(
  client: ParetoClient,
  { enabled }: { enabled?: boolean } = {},
) {
  return liveQueryOptions(client, {
    read: "get_my_organizations",
    enabled,
    queryKey: organizationKeys.mine(),
    staleTime: CACHE_TIERS.REALTIME,
    toData: (reply): MyOrganization[] =>
      parseReply(z.array(myOrganizationSchema), reply, "get_my_organizations").map(
        ({ id, public_id, name, updated_at, org_role }) => ({
          id,
          publicId: public_id,
          name,
          updatedAt: updated_at,
          orgRole: org_role,
        }),
      ),
  });
}

interface MyInvitation {
  organizationName: string;
  orgRole: OrgRole;
  invitedBy: string;
}

const myInvitationSchema = z.object({
  organization_name: z.string(),
  org_role: z.enum(ORG_ROLES),
  invited_by: z.string(),
});

export type InvitationReading =
  { invitation: MyInvitation } | { refusal: "invitation_closed" | "invitation_for_another" };

export function myInvitationQueryOptions(
  client: ParetoClient,
  code: string,
  { enabled }: { enabled?: boolean } = {},
) {
  return liveQueryOptions(client, {
    read: "get_my_invitation",
    args: { p_code: code },
    enabled,
    queryKey: organizationKeys.myInvitation(code),
    staleTime: CACHE_TIERS.REALTIME,
    toData: (reply): InvitationReading => {
      const invitation = parseReply(myInvitationSchema, reply, "get_my_invitation");
      return {
        invitation: {
          organizationName: invitation.organization_name,
          orgRole: invitation.org_role,
          invitedBy: invitation.invited_by,
        },
      };
    },
    toDataWhenRefused: ({ code: refusal }) =>
      refusal === "invitation_closed" || refusal === "invitation_for_another"
        ? { refusal }
        : undefined,
  });
}
