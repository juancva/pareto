import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { APP_ROLES, type UserProfile } from "@repo/types/auth";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { personSchema, toPerson } from "./person";

export const profileKeys = {
  mine: () => ["profile", "mine"] as const,
  change: (change: "update" | "theme") => [...profileKeys.mine(), change] as const,
};

export const profileSchema: z.ZodType<UserProfile> = personSchema.extend({
  theme_preference: z.enum(["light", "dark", "system"]).catch("light"),
  app_role: z.enum(APP_ROLES),
  updated_at: z.string(),
});

export function toProfile(raw: UserProfile, supabase: DbClient) {
  return {
    ...toPerson(raw, supabase),
    themePreference: raw.theme_preference,
    appRole: raw.app_role,
    updatedAt: raw.updated_at,
  };
}

export type Profile = ReturnType<typeof toProfile>;

export function profileQueryOptions(client: DbClient) {
  return liveQueryOptions(client, {
    read: "get_my_profile",
    queryKey: profileKeys.mine(),
    staleTime: CACHE_TIERS.STABLE,
    toData: (reply): Profile | null =>
      reply ? toProfile(parseReply(profileSchema, reply, "get_my_profile"), client) : null,
  });
}
