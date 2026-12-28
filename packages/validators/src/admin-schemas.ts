import { z } from "zod/v4";
import { APP_ROLES } from "@repo/types/auth";
import { emailSchema } from "./password-schemas";
import { unchangedOrValidName } from "./person-name";

export const adminEditUserSchema = (saved: { firstName: string; lastName: string }) =>
  z.object({
    firstName: unchangedOrValidName("firstName", saved),
    lastName: unchangedOrValidName("lastName", saved),
    email: emailSchema,
    appRole: z.enum(APP_ROLES),
  });

export type AdminEditUserInput = z.infer<ReturnType<typeof adminEditUserSchema>>;
