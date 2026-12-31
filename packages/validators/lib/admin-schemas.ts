import { z } from "zod/v4";
import { APP_ROLES } from "@repo/types/auth";
import { emailSchema, isSameEmail } from "./auth-schemas";
import { editedNamesSchema, type SavedNames } from "./person-name";

export const adminEditUserSchema = (saved: SavedNames) =>
  editedNamesSchema(saved).extend({ email: emailSchema, appRole: z.enum(APP_ROLES) });

export const inviteToAppSchema = editedNamesSchema({ firstName: null, lastName: null })
  .extend({
    email: emailSchema,
    appRole: z.enum(APP_ROLES),
    repeatedEmail: z.string(),
    replaces: z.string().optional(),
  })
  .refine(
    ({ email, appRole, repeatedEmail }) => appRole !== "admin" || isSameEmail(email, repeatedEmail),
    { message: "Repeat the same address to invite an Admin", path: ["repeatedEmail"] },
  );

export type InviteToAppValues = z.infer<typeof inviteToAppSchema>;

export type AdminEditUserInput = z.infer<ReturnType<typeof adminEditUserSchema>>;
