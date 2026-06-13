"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import type { ThemePreference } from "@repo/types/auth";

import { profileKeys } from "./query-keys/profile";
import { useRealtimeProfile } from "./use-realtime-profile";
import { profileQueryOptions } from "./queries/profile";

interface UseProfileOptions {
  /**
   * Low-frequency refetch fallback for consumers that must observe profile
   * flips (e.g. is_active) even when the realtime broadcast is missed (tab
   * offline or asleep at the moment of the change). The interval only runs
   * while the tab is focused (React Query pauses it in background tabs), and
   * regaining focus always refetches, covering the tab-was-hidden window.
   * Realtime stays the primary freshness path; this never replaces it.
   */
  pollIntervalMs?: number;
}

/** Fetches the current user's profile with app and org-level role. */
function useProfile({ pollIntervalMs }: UseProfileOptions = {}) {
  useRealtimeProfile();

  return useQuery({
    ...profileQueryOptions(createClient()),
    ...(pollIntervalMs !== undefined && {
      refetchInterval: pollIntervalMs,
      refetchOnWindowFocus: "always" as const,
    }),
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
      // RPC CASE logic for nullable fields: clear=true -> NULL, value IS NOT NULL -> update,
      // value omitted (undefined) -> RPC default NULL + clear=false -> keep existing.
      // theme_preference has no clear path (NOT NULL column); omitted param means "keep existing".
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
  });
}

export { useProfile, useUpdateProfile, useUpdateOrganizationName };
export type { UpdateProfileParams };
