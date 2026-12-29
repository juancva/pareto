import { z } from "zod/v4";
import { APP_ROLES } from "@repo/types/auth";
import { emailSchema } from "./auth-schemas";
import { unchangedOrValidName } from "./person-name";

export const APP_NAME_MAX_LENGTH = 100;

export const appNameSchema = z.string().trim().min(1).max(APP_NAME_MAX_LENGTH);

export const adminEditUserSchema = (saved: { firstName: string; lastName: string }) =>
  z.object({
    firstName: unchangedOrValidName("firstName", saved),
    lastName: unchangedOrValidName("lastName", saved),
    email: emailSchema,
    appRole: z.enum(APP_ROLES),
  });

export type AdminEditUserInput = z.infer<ReturnType<typeof adminEditUserSchema>>;
