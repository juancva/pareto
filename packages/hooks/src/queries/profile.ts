import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import {
  APP_ROLES,
  ORG_ROLES,
  type AppRole,
  type OrgRole,
  type ThemePreference,
  type UserProfile,
} from "@repo/types/auth";

import { profileKeys } from "../query-keys/profile";
import { CACHE_TIERS } from "../query-config";

interface Profile {
  id: string;
  organizationId: string | null;
  organizationName: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  timezone: string | null;
  themePreference: ThemePreference;
  appRole: AppRole;
  isActive: boolean;
  deactivatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  orgRole: OrgRole;
}

export const profileSchema: z.ZodType<UserProfile> = z.object({
  id: z.string(),
  organization_id: z.string().nullable(),
  organization_name: z.string().nullable(),
  email: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  timezone: z.string().nullable(),
  theme_preference: z.enum(["light", "dark", "system"]).catch("light"),
  app_role: z.enum(APP_ROLES),
  is_active: z.boolean(),
  deactivated_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  org_role: z.enum(ORG_ROLES),
});

export function toProfile(raw: UserProfile, supabase: ParetoClient): Profile {
  return {
    id: raw.id,
    organizationId: raw.organization_id,
    organizationName: raw.organization_name,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url
      ? getPublicStorageUrl(supabase, STORAGE_BUCKETS.AVATARS, raw.avatar_url, raw.updated_at)
      : null,
    timezone: raw.timezone,
    themePreference: raw.theme_preference,
    appRole: raw.app_role,
    isActive: raw.is_active,
    deactivatedAt: raw.deactivated_at,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    orgRole: raw.org_role,
  };
}

export function profileQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: profileKeys.mine(),
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await client.rpc("get_my_profile");
      if (error) throw toAppError(error);
      if (!data) return null;
      return toProfile(parseReply(profileSchema, data, "get_my_profile"), client);
    },
  });
}

export type { Profile };
