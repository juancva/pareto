"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError, FALLBACK_MESSAGE } from "@pareto/db/errors";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@pareto/db/storage";

import { profileKeys } from "./query-keys/profile";
import { CACHE_TIERS } from "./query-config";
import { useRealtimeProfile } from "./use-realtime-profile";
import {
  isThemePreference,
  type AppRole,
  type OrgRole,
  type ThemePreference,
  type UserProfile as ProfileRaw,
} from "@pareto/types/auth";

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

/** Fetches the current user's profile with app and org-level role. */
function useProfile() {
  useRealtimeProfile();

  return useQuery({
    queryKey: profileKeys.mine(),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_my_profile");
      if (error) throw toAppError(error);
      if (!data) return null;
      if (!isProfileRaw(data)) {
        // Log only the shape (keys), never values: data includes email, names, org id (PII).
        // Future session-replay tools (LogRocket, FullStory, Sentry Replay) ingest console.error.
        console.error(
          "[pareto/hooks] Unexpected profile shape from get_my_profile RPC",
          { shape: Object.keys((data ?? {}) as Record<string, unknown>) },
        );
        throw new Error(FALLBACK_MESSAGE);
      }
      return toProfile(data, supabase);
    },
    staleTime: CACHE_TIERS.STABLE,
  });
}

/** undefined = keep existing value, null = clear field to NULL. theme_preference cannot be cleared (not nullable). */
interface UpdateProfileParams {
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
  timezone?: string | null;
  themePreference?: ThemePreference;
}

/** Updates the current user's profile fields. Pass null to clear a field. */
function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      firstName,
      lastName,
      avatarUrl,
      timezone,
      themePreference,
    }: UpdateProfileParams) => {
      const supabase = createClient();
      // RPC CASE logic for nullable fields: clear=true -> NULL, value IS NOT NULL -> update, value IS NULL + clear=false -> keep existing.
      // undefined ?? null sends null + clear=false, which correctly falls through to "keep existing".
      // theme_preference has no clear path (NOT NULL column); null param means "keep existing".
      const { data, error } = await supabase.rpc("update_my_profile", {
        p_first_name: firstName ?? undefined,
        p_last_name: lastName ?? undefined,
        p_avatar_url: avatarUrl ?? undefined,
        p_timezone: timezone ?? undefined,
        p_theme_preference: themePreference ?? undefined,
        p_clear_first_name: firstName === null,
        p_clear_last_name: lastName === null,
        p_clear_avatar_url: avatarUrl === null,
        p_clear_timezone: timezone === null,
      });
      if (error) throw toAppError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.mine() });
    },
  });
}

/** Updates the current user's organization name. Locks auto-naming permanently. */
function useUpdateOrganizationName() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (name: string) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("update_my_organization_name", { p_name: name });
      if (error) throw toAppError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.mine() });
    },
    onError: (err) => console.error("[pareto/hooks] useUpdateOrganizationName mutation error", err),
  });
}

export { useProfile, useUpdateProfile, useUpdateOrganizationName };
export type { Profile, UpdateProfileParams };
