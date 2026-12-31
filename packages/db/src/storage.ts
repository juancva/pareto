import type { DbClient } from "./types";

export const STORAGE_BUCKETS = {
  AVATARS: "avatars",
  FILES: "files",
} as const;

export function getAvatarUrl(client: DbClient, path: string): string {
  return client.storage.from(STORAGE_BUCKETS.AVATARS).getPublicUrl(path).data.publicUrl;
}
