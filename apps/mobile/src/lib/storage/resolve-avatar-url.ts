/**
 * Resolve a Supabase Storage avatar path to a fully-qualified public URL.
 *
 * Accepts:
 *   - A storage object key like "{userId}/avatar.webp" (relative path)
 *   - An already-absolute URL (returned as-is for backwards compatibility)
 *   - null / undefined (returns null)
 *
 * Builds the URL directly from EXPO_PUBLIC_SUPABASE_URL because the
 * avatars bucket is public; no signed-URL round-trip is needed.
 */
import { env } from "@/lib/env";

export function resolveAvatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.includes("://")) return path;
  return `${env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${path}`;
}
