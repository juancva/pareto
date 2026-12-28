import type { DbClient } from "./types";

export const STORAGE_BUCKETS = {
  AVATARS: "avatars",
  FILES: "files",
} as const;

export function getPublicStorageUrl(
  client: DbClient,
  bucket: string,
  path: string,
  version?: string | number | null,
): string {
  const url = client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  if (version == null || version === "") return url;
  return `${url}?v=${encodeURIComponent(String(version))}`;
}
