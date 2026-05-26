// Server-safe module (no "use client"): types + mapper + queryOptions factory.
// Imported by both the client hook (use-profile.ts) and any RSC prefetch.
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError, FALLBACK_MESSAGE } from "@pareto/db/errors";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@pareto/db/storage";
import {
  isThemePreference,
  type AppRole,
  type OrgRole,
  type ThemePreference,
  type UserProfile as ProfileRaw,
} from "@pareto/types/auth";

import { profileKeys } from "../query-keys/profile";
import { CACHE_TIERS } from "../query-config";

/** CamelCase DTO for UI consumption. Equivalent to ProfileDetail tier (see lib/types/dto-tiers.ts). */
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

function isProfileRaw(value: unknown): value is ProfileRaw {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.email === "string" &&
    (v.app_role === "admin" || v.app_role === "standard") &&
    (v.org_role === "owner" || v.org_role === "admin" || v.org_role === "member")
  );
}

function toProfile(raw: ProfileRaw, supabase: ParetoClient): Profile {
  let themePreference: ThemePreference;
  if (isThemePreference(raw.theme_preference)) {
    themePreference = raw.theme_preference;
  } else {
    console.error("[pareto/hooks] Unexpected theme_preference value from get_my_profile RPC", {
      received: raw.theme_preference,
    });
    themePreference = "light";
  }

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
    themePreference,
    appRole: raw.app_role,
    isActive: raw.is_active,
    deactivatedAt: raw.deactivated_at,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    orgRole: raw.org_role,
  };
}

/** Fetches the current user's profile with app and org-level role. Shared by the
 *  client hook and any server prefetch: same key + same mapper = no shape drift. */
export function profileQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: profileKeys.mine(),
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await client.rpc("get_my_profile");
      if (error) throw toAppError(error);
      if (!data) return null;
      if (!isProfileRaw(data)) {
        // Log only the shape (keys), never values: data includes email, names, org id (PII).
        console.error("[pareto/hooks] Unexpected profile shape from get_my_profile RPC", {
          shape: Object.keys((data ?? {}) as Record<string, unknown>),
        });
        throw new Error(FALLBACK_MESSAGE);
      }
      return toProfile(data, client);
    },
  });
}

export { isProfileRaw, toProfile };
export type { Profile };
