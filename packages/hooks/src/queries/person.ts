import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";

export const personSchema = z.object({
  id: z.string(),
  email: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  is_active: z.boolean(),
});

export function avatarUrlOf(path: string | null, client: DbClient): string | null {
  return path ? getPublicStorageUrl(client, STORAGE_BUCKETS.AVATARS, path) : null;
}

export function toPerson(raw: z.infer<typeof personSchema>, client: DbClient) {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: avatarUrlOf(raw.avatar_url, client),
    isActive: raw.is_active,
  };
}
