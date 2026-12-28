import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { AppError } from "@repo/db/errors";
import { removeUnsavedAvatar, removeUnusedAvatars } from "@repo/storage";
import { reportHiddenFailure } from "@/lib/errors/report-failure";

interface AvatarOnProfile {
  userId: string;
  savedPath: string | null | undefined;
  replacedUrl: string | null;
  readProfile: () => Promise<{ avatarUrl: string | null } | null | undefined>;
}

export async function makeNextReadFresh(
  queryClient: QueryClient,
  queryKey: QueryKey,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey, exact: true });
  await queryClient.invalidateQueries({ queryKey, exact: true, refetchType: "none" });
}

export async function saveWithAvatar(
  { userId, savedPath, replacedUrl, readProfile }: AvatarOnProfile,
  saveProfile: () => Promise<unknown>,
): Promise<void> {
  const report = (error: unknown) => reportHiddenFailure("avatar.remove-unused", error, { userId });
  const readSavedUrl = async () => {
    const profile = await readProfile();
    if (!profile) throw new AppError("not_found");
    return profile.avatarUrl;
  };
  try {
    await saveProfile();
  } catch (error) {
    if (savedPath) await removeUnsavedAvatar(savedPath, readSavedUrl).catch(report);
    throw error;
  }
  if (savedPath === undefined) return;
  await removeUnusedAvatars({ userId, savedPath, replacedUrl, readSavedUrl }).catch(report);
}
