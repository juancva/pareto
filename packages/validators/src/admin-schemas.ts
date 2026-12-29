import { z } from "zod/v4";
import { APP_ROLES } from "@repo/types/auth";
import { emailSchema } from "./auth-schemas";
import { editedNamesSchema, type SavedNames } from "./person-name";

export const APP_NAME_MAX_LENGTH = 100;

export const appNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(APP_NAME_MAX_LENGTH, `Name must be ${APP_NAME_MAX_LENGTH} characters or fewer`);

export const adminEditUserSchema = (saved: SavedNames) =>
  editedNamesSchema(saved).extend({ email: emailSchema, appRole: z.enum(APP_ROLES) });

export type AdminEditUserInput = z.infer<ReturnType<typeof adminEditUserSchema>>;
