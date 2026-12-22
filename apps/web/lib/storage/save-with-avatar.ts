import { removeUnsavedAvatar, removeUnusedAvatars } from "@repo/storage";
import { reportHiddenFailure } from "@/lib/errors/report-failure";

interface AvatarOnProfile {
  userId: string;
  savedPath: string | null | undefined;
  replacedUrl: string | null;
  readSavedPath: () => Promise<string | null>;
}

export async function saveWithAvatar(
  { userId, savedPath, replacedUrl, readSavedPath }: AvatarOnProfile,
  saveProfile: () => Promise<unknown>,
): Promise<void> {
  const report = (error: unknown) => reportHiddenFailure("avatar.remove-unused", error, { userId });
  try {
    await saveProfile();
  } catch (error) {
    if (savedPath) await removeUnsavedAvatar(savedPath, readSavedPath).catch(report);
    throw error;
  }
  if (savedPath === undefined) return;
  await removeUnusedAvatars({ userId, savedPath, replacedUrl, readSavedPath }).catch(report);
}
