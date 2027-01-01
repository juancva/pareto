import { z } from "zod/v4";
import { WORKSPACE_ROLES } from "@repo/types/auth";
import { emailSchema } from "./auth-schemas";

export const workspaceNameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name must be 100 characters or fewer");

export const invitePersonSchema = z.object({
  email: emailSchema,
  workspaceRole: z.enum(WORKSPACE_ROLES),
});

export type InvitePersonValues = z.infer<typeof invitePersonSchema>;
