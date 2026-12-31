import { z } from "zod/v4";

export const PASSWORD_RULES = [
  { label: "At least 8 characters", regex: /.{8,}/ },
  { label: "Uppercase letter", regex: /[A-Z]/ },
  { label: "Lowercase letter", regex: /[a-z]/ },
  { label: "Number", regex: /[0-9]/ },
] as const;

export const emailSchema = z
  .string()
  .min(1, "Email is required")
  .max(254, "Email must be 254 characters or fewer")
  .email("Please enter a valid email");

export function isSameEmail(a: string, b: string): boolean {
  return a.normalize("NFC").toLowerCase() === b.normalize("NFC").toLowerCase();
}

const LONGEST_PASSWORD_IN_BYTES = 72;

export const passwordSchema = z
  .string()
  .min(1, "Password is required")
  .refine(
    (p) => new TextEncoder().encode(p).length <= LONGEST_PASSWORD_IN_BYTES,
    "Password is too long. Use 72 characters or fewer; accents and emojis count as more than one.",
  )
  .refine(
    (p) => PASSWORD_RULES.every((r) => r.regex.test(p)),
    "Password does not meet all requirements",
  );

const currentPasswordSchema = z.string().min(1, "Current password is required");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required"),
});

export const emailOnlySchema = z.object({ email: emailSchema });

export const signUpCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export const updatePasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const signUpSchema = updatePasswordSchema.safeExtend({ email: emailSchema });

export const changePasswordWithCurrentSchema = updatePasswordSchema
  .safeExtend({ currentPassword: currentPasswordSchema })
  .refine((d) => d.currentPassword !== d.password, {
    message: "New password must be different from current password",
    path: ["password"],
  });

export const changeEmailSchema = (currentEmail: string) =>
  z.object({
    currentPassword: currentPasswordSchema,
    email: emailSchema.refine(
      (email) => !isSameEmail(email, currentEmail),
      "New email must be different from your current address",
    ),
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type EmailOnlyValues = z.infer<typeof emailOnlySchema>;
export type SignUpValues = z.infer<typeof signUpSchema>;
export type SignUpCodeValues = z.infer<typeof signUpCodeSchema>;
export type UpdatePasswordValues = z.infer<typeof updatePasswordSchema>;
export type ChangePasswordWithCurrentValues = z.infer<typeof changePasswordWithCurrentSchema>;
export type ChangeEmailValues = z.infer<ReturnType<typeof changeEmailSchema>>;
