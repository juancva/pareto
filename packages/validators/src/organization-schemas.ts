import { z } from "zod/v4";
import { ORG_ROLES } from "@repo/types/auth";
import { emailSchema } from "./password-schemas";

export const organizationNameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name must be 100 characters or fewer");

export const invitePersonSchema = z.object({ email: emailSchema, orgRole: z.enum(ORG_ROLES) });

export type InvitePersonValues = z.infer<typeof invitePersonSchema>;
