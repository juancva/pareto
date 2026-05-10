import { z } from "zod/v4";

export const adminEditUserSchema = z.object({
  firstName: z
    .string()
    .min(2, "First name must be at least 2 characters")
    .max(100, "First name must be 100 characters or fewer"),
  lastName: z
    .string()
    .min(2, "Last name must be at least 2 characters")
    .max(100, "Last name must be 100 characters or fewer"),
  email: z
    .string()
    .min(1, "Email is required")
    .email("Please enter a valid email")
    .max(254, "Email must be 254 characters or fewer"),
  appRole: z.enum(["admin", "standard"]),
});

export type AdminEditUserInput = z.infer<typeof adminEditUserSchema>;
