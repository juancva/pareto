import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { APP_ROLES } from "@repo/types/auth";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { offsetPageOf } from "./page-schemas";

export const appInvitationsKeys = {
  all: ["admin", "app-invitations"] as const,
  list: (filters: object) => [...appInvitationsKeys.all, filters] as const,
};

const appInvitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  app_role: z.enum(APP_ROLES),
  created_at: z.string(),
  expires_at: z.string(),
  is_usable: z.boolean(),
});

const appInvitationPageSchema = offsetPageOf(appInvitationSchema);

export interface AppInvitationsParams {
  page: number;
  pageSize: number;
  search: string;
}

function toAppInvitation(raw: z.infer<typeof appInvitationSchema>) {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    appRole: raw.app_role,
    invitedAt: raw.created_at,
    expiresAt: raw.expires_at,
    isUsable: raw.is_usable,
  };
}

export type AppInvitation = ReturnType<typeof toAppInvitation>;

export function appInvitationsQueryOptions(
  client: DbClient,
  { page, pageSize, search }: AppInvitationsParams,
) {
  return liveQueryOptions(client, {
    read: "get_app_invitations",
    args: { p_page: page, p_page_size: pageSize, p_search: search },
    queryKey: appInvitationsKeys.list({ page, pageSize, search }),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply) => {
      const invitations = parseReply(appInvitationPageSchema, reply, "get_app_invitations");
      return {
        invitations: invitations.data.map(toAppInvitation),
        total: invitations.total,
        totalPages: invitations.total_pages,
      };
    },
  });
}
