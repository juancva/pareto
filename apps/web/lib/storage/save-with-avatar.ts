import type { FetchQueryOptions, QueryClient, QueryKey } from "@tanstack/react-query";
import { AppError } from "@repo/db/errors";
import { removeUnsavedAvatar, removeUnusedAvatars } from "@repo/storage";
import { reportHiddenFailure } from "@/lib/errors/report-failure";

interface AvatarOnProfile {
  userId: string;
  savedPath: string | null | undefined;
  replacedUrl: string | null;
  readProfile: () => Promise<{ avatarUrl: string | null } | null | undefined>;
}

type QueryToRead<T, TKey extends QueryKey> = {
  queryKey: TKey;
  queryFn?: FetchQueryOptions<T, Error, T, TKey>["queryFn"];
};

export async function fetchFresh<T, TKey extends QueryKey>(
  queryClient: QueryClient,
  { queryKey, queryFn }: QueryToRead<T, TKey>,
): Promise<T> {
  await queryClient.cancelQueries({ queryKey, exact: true });
  return queryClient.fetchQuery({ queryKey, queryFn, staleTime: 0 });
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
