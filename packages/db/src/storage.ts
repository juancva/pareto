import type { ParetoClient } from "./client";

/**
 * Canonical bucket name constants. Single source of truth for bucket IDs
 * shared between web and mobile. Mirrors the [storage.buckets.*] sections
 * in supabase/config.toml and the bucket creation migrations.
 */
export const STORAGE_BUCKETS = {
  AVATARS: "avatars",
  FILES: "files",
  TEMP: "temp",
} as const;

/**
 * Returns the public URL for a storage object. Synchronous, no network call.
 * Only meaningful for buckets configured `public = true`. For private buckets,
 * use client.storage.from(bucket).createSignedUrl(path, expiresIn) instead.
 *
 * URL composition is delegated to the Supabase client so it stays in sync with
 * whatever `supabaseUrl` was used to construct the client (local, preview, prod).
 *
 * `version`: optional cache-bust token (typically a row's `updated_at`). With
 * `upsert: true` uploads the same path returns the same public URL, so the
 * browser can serve stale bytes after a re-upload. Passing the row's update
 * timestamp produces a new query string on every change, forcing a refetch.
 */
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
