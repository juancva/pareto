"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import type { ThemePreference } from "@repo/types/auth";

import { profileKeys, profileQueryOptions, profileSchema, toProfile } from "./queries/profile";
import { saveVersioned } from "./use-edit-version";

interface UpdateProfileParams {
  expectedUpdatedAt: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string | null;
  themePreference?: ThemePreference;
}

function useProfileChange<Input>(
  change: "update" | "theme",
  toUpdate: (input: Input) => UpdateProfileParams | Promise<UpdateProfileParams>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: profileKeys.change(change),
    scope: { id: "profile" },
    mutationFn: async (input: Input) => {
      const { avatarUrl, expectedUpdatedAt, ...update } = await toUpdate(input);
      const save = async () => {
        const supabase = createClient();
        const { data, error } = await supabase.rpc("update_my_profile", {
          p_expected_updated_at: expectedUpdatedAt,
          p_first_name: update.firstName,
          p_last_name: update.lastName,
          p_avatar_url: avatarUrl ?? undefined,
          p_theme_preference: update.themePreference,
          p_clear_avatar_url: avatarUrl === null,
        });
        if (error) throw toAppError(error);
        return toProfile(parseReply(profileSchema, data, "update_my_profile"), supabase);
      };
      const queryKey = profileKeys.mine();
      return saveVersioned(queryClient, { queryKey, idField: "id", expectedUpdatedAt, save });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: profileKeys.mine() }),
  });
}

const useUpdateProfile = () => useProfileChange("update", (update: UpdateProfileParams) => update);

function useUpdateTheme() {
  const queryClient = useQueryClient();

  return useProfileChange("theme", async (themePreference: ThemePreference) => {
    await queryClient.invalidateQueries({ queryKey: profileKeys.mine(), refetchType: "none" });
    const latest = await queryClient.fetchQuery(profileQueryOptions(createClient()));
    if (!latest) throw new AppError("not_found");
    return { themePreference, expectedUpdatedAt: latest.updatedAt };
  });
}

export { useUpdateProfile, useUpdateTheme };
export type { UpdateProfileParams };
