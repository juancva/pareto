import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import { ORG_ROLES, type OrgRole } from "@repo/types/auth";

import { organizationKeys } from "../query-keys/organizations";
import { CACHE_TIERS } from "../query-config";

export interface MyOrganization {
  id: string;
  name: string;
  orgRole: OrgRole;
}

const myOrganizationSchema = z.object({
  id: z.string(),
  name: z.string(),
  org_role: z.enum(ORG_ROLES),
});

export function myOrganizationsQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: organizationKeys.mine(),
    staleTime: CACHE_TIERS.REALTIME,
    queryFn: async (): Promise<MyOrganization[]> => {
      const { data, error } = await client.rpc("get_my_organizations");
      if (error) throw toAppError(error);
      return parseReply(z.array(myOrganizationSchema), data, "get_my_organizations").map(
        ({ id, name, org_role }) => ({ id, name, orgRole: org_role }),
      );
    },
  });
}

export interface MyInvitation {
  organizationName: string;
  orgRole: OrgRole;
  invitedBy: string;
}

const myInvitationSchema = z.object({
  organization_name: z.string(),
  org_role: z.enum(ORG_ROLES),
  invited_by: z.string(),
});

export async function readMyInvitation(client: ParetoClient, code: string): Promise<MyInvitation> {
  const { data, error } = await client.rpc("get_my_invitation", { p_code: code });
  if (error) throw toAppError(error);
  const { organization_name, org_role, invited_by } = parseReply(
    myInvitationSchema,
    data,
    "get_my_invitation",
  );
  return { organizationName: organization_name, orgRole: org_role, invitedBy: invited_by };
}
