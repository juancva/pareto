import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { APP_ROLES, ORG_ROLES } from "@repo/types/auth";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";

export const organizationKeys = {
  all: ["organizations"] as const,
  mine: () => [...organizationKeys.all, "mine"] as const,
  myInvitation: (code: string) => [...organizationKeys.all, "my-invitation", code] as const,
  one: (id: string) => [...organizationKeys.all, id] as const,
  members: (id: string, filters: object) =>
    [...organizationKeys.one(id), "members", filters] as const,
  invitations: (id: string) => [...organizationKeys.one(id), "invitations"] as const,
};

const myOrganizationSchema = z.object({
  id: z.string(),
  public_id: z.string(),
  name: z.string(),
  updated_at: z.string(),
  org_role: z.enum(ORG_ROLES),
});

function toMyOrganization(raw: z.infer<typeof myOrganizationSchema>) {
  return {
    id: raw.id,
    publicId: raw.public_id,
    name: raw.name,
    updatedAt: raw.updated_at,
    orgRole: raw.org_role,
  };
}

export type MyOrganization = ReturnType<typeof toMyOrganization>;

export const renamedOrganizationSchema = z
  .object({ id: z.string(), name: z.string(), updated_at: z.string() })
  .transform(({ id, name, updated_at }) => ({ id, name, updatedAt: updated_at }));

export function myOrganizationsQueryOptions(
  client: DbClient,
  { enabled }: { enabled?: boolean } = {},
) {
  return liveQueryOptions(client, {
    read: "get_my_organizations",
    enabled,
    queryKey: organizationKeys.mine(),
    staleTime: CACHE_TIERS.FRESH,
    toData: (reply) =>
      parseReply(z.array(myOrganizationSchema), reply, "get_my_organizations").map(
        toMyOrganization,
      ),
  });
}

const myInvitationSchema = z.union([
  z
    .object({
      organization_name: z.string(),
      org_role: z.enum(ORG_ROLES),
      invited_by: z.string(),
      expires_at: z.string(),
    })
    .transform(({ organization_name, org_role, invited_by, expires_at }) => ({
      kind: "organization" as const,
      organizationName: organization_name,
      orgRole: org_role,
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
    queryKey: organizationKeys.myInvitation(code),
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
