"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { profileKeys } from "@/lib/query-keys/profile";
import { CACHE_TIERS } from "@/lib/query-config";

/** Shape returned by get_my_profile() RPC */
interface Profile {
  id: string;
  tenantId: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  roles: string[];
}

/** Raw JSON shape from the RPC (snake_case) */
interface ProfileRaw {
  id: string;
  tenant_id: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_active: boolean;
  onboarding_completed_at: string | null;
  created_at: string;
  updated_at: string;
  roles: string[];
}

function toProfile(raw: ProfileRaw): Profile {
  return {
    id: raw.id,
    tenantId: raw.tenant_id,
    displayName: raw.display_name,
    avatarUrl: raw.avatar_url,
    isActive: raw.is_active,
    onboardingCompletedAt: raw.onboarding_completed_at,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    roles: raw.roles ?? [],
  };
}

/** Fetches the current user's profile with roles. */
function useProfile() {
  const supabase = createClient();

  return useQuery({
    queryKey: profileKeys.mine(),
    staleTime: CACHE_TIERS.STANDARD,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_profile");
      if (error) throw error;
      if (!data) return null;
      return toProfile(data as unknown as ProfileRaw);
    },
  });
}

interface UpdateProfileParams {
  displayName?: string;
  avatarUrl?: string;
}

/** Updates the current user's display name and/or avatar URL. */
function useUpdateProfile() {
  const supabase = createClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ displayName, avatarUrl }: UpdateProfileParams) => {
      const { data, error } = await supabase.rpc("update_my_profile", {
        p_display_name: displayName ?? null,
        p_avatar_url: avatarUrl ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.all });
    },
  });
}

export { useProfile, useUpdateProfile };
export type { Profile, UpdateProfileParams };
