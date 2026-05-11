import type { ParetoClient } from "./client";

/**
 * Returns the public URL for a storage object. Synchronous, no network call.
 * Only meaningful for buckets configured `public = true`. For private buckets,
 * use client.storage.from(bucket).createSignedUrl(path, expiresIn) instead.
 *
 * URL composition is delegated to the Supabase client so it stays in sync with
 * whatever `supabaseUrl` was used to construct the client (local, preview, prod).
 */
export function getPublicStorageUrl(
  client: ParetoClient,
  bucket: string,
  path: string,
): string {
  return client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
