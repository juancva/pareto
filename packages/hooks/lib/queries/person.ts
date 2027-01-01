import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { getAvatarUrl } from "@repo/db/storage";

export const personSchema = z.object({
  id: z.string(),
  email: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  is_active: z.boolean(),
});

export function avatarUrlOf(path: string | null, client: DbClient): string | null {
  return path ? getAvatarUrl(client, path) : null;
}

type RawPerson<Email> = Omit<z.infer<typeof personSchema>, "email"> & { email: Email };

export function toPerson<Email extends string | null>(raw: RawPerson<Email>, client: DbClient) {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: avatarUrlOf(raw.avatar_url, client),
    isActive: raw.is_active,
  };
}
