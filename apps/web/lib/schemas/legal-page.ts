import { z } from "zod/v4";

export const upsertLegalPageSchema = z.object({
  slug: z.enum(["terms", "privacy"]),
  title: z.string().min(1).max(200),
  content_html: z.string(),
  is_published: z.boolean(),
});

export type UpsertLegalPageInput = z.infer<typeof upsertLegalPageSchema>;
