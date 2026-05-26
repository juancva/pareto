"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import { toAppError } from "@pareto/db/errors";
import type { ThemePreference } from "@pareto/types/auth";

import { profileKeys } from "./query-keys/profile";
import { useRealtimeProfile } from "./use-realtime-profile";
import { profileQueryOptions } from "./queries/profile";

/** Fetches the current user's profile with app and org-level role. */
function useProfile() {
  useRealtimeProfile();

  return useQuery(profileQueryOptions(createClient()));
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
    onError: (err) => console.error("[pareto/hooks] useUpdateOrganizationName mutation error", err),
  });
}

export { useProfile, useUpdateProfile, useUpdateOrganizationName };
export type { UpdateProfileParams };
