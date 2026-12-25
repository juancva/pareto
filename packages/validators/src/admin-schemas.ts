import { z } from "zod/v4";
import { APP_ROLES } from "@repo/types/auth";
import { emailSchema } from "./password-schemas";

interface SavedNames {
  firstName: string;
  lastName: string;
}

const unchangedOrValidName = (label: string, saved: string) =>
  z
    .string()
    .refine((name) => name === saved || name.trim().length >= 2, {
      message: `${label} must be at least 2 characters`,
    })
    .refine((name) => name === saved || name.length <= 100, {
      message: `${label} must be 100 characters or fewer`,
    });

export const adminEditUserSchema = (saved: SavedNames) =>
  z.object({
    firstName: unchangedOrValidName("First name", saved.firstName),
    lastName: unchangedOrValidName("Last name", saved.lastName),
    email: emailSchema,
    appRole: z.enum(APP_ROLES),
  });

export type AdminEditUserInput = z.infer<ReturnType<typeof adminEditUserSchema>>;
