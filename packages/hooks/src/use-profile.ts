"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import type { ThemePreference } from "@repo/types/auth";

import { profileKeys } from "./query-keys/profile";
import { useRealtimeProfile } from "./use-realtime-profile";
import { profileQueryOptions } from "./queries/profile";

interface UseProfileOptions {
  pollIntervalMs?: number;
}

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

interface UpdateProfileParams {
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
  timezone?: string | null;
  themePreference?: ThemePreference;
}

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
