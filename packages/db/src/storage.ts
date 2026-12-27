import type { ParetoClient } from "./types";

export const STORAGE_BUCKETS = {
  AVATARS: "avatars",
  FILES: "files",
  TEMP: "temp",
} as const;

export function getPublicStorageUrl(
  client: ParetoClient,
  bucket: string,
  path: string,
  version?: string | number | null,
): string {
  const url = client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  if (version == null || version === "") return url;
  return `${url}?v=${encodeURIComponent(String(version))}`;
}
