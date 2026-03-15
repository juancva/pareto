"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { toAppError } from "@/lib/supabase/errors";
import { profileKeys } from "@/lib/query-keys/profile";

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

function isProfileRaw(value: unknown): value is ProfileRaw {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof (value as ProfileRaw).id === "string"
  );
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
  return useQuery({
    queryKey: profileKeys.mine(),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_my_profile");
      if (error) throw toAppError(error);
      if (!data) return null;
      if (!isProfileRaw(data)) {
        throw new Error("Unexpected profile shape from server.");
      }
      return toProfile(data);
    },
  });
}

interface UpdateProfileParams {
  displayName?: string | null;
  avatarUrl?: string | null;
}

/** Updates the current user's display name and/or avatar URL. Pass null to clear a field. */
function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ displayName, avatarUrl }: UpdateProfileParams) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("update_my_profile", {
        p_display_name: displayName === null ? null : (displayName ?? null),
        p_avatar_url: avatarUrl === null ? null : (avatarUrl ?? null),
        p_clear_display_name: displayName === null,
        p_clear_avatar_url: avatarUrl === null,
      });
      if (error) throw toAppError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.all });
    },
  });
}

export { useProfile, useUpdateProfile };
export type { Profile, UpdateProfileParams };
