import type { DbClient } from "./types";

export const STORAGE_BUCKETS = {
  AVATARS: "avatars",
  FILES: "files",
} as const;

export function getPublicStorageUrl(client: DbClient, bucket: string, path: string): string {
  return client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
