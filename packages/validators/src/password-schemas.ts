import { z } from "zod/v4";
import { PASSWORD_RULES } from "./validate-password";

// z.string().email() is deprecated in Zod v4 but z.email().min(1) shows wrong error for empty input
export const emailSchema = z
  .string()
  .min(1, "Email is required")
  .max(254, "Email must be 254 characters or fewer")
  .email("Please enter a valid email");

export const passwordSchema = z
  .string()
  .min(1, "Password is required")
  // No explicit .min(8): the 8-char minimum is enforced by PASSWORD_RULES (.{8,}) and surfaced
  // live by the requirements checklist. A separate min(8) message would duplicate that checklist
  // row, so length failures fall through to the generic "does not meet all requirements" below.
  // S1-S13: bcrypt silently truncates at 72 bytes; cap here to prevent false-sense of
  // entropy on long passwords and to surface the limit as a clear validation error.
  .max(72, "Password must be 72 characters or fewer")
  .refine(
    (p) => PASSWORD_RULES.every((r) => r.regex.test(p)),
    "Password does not meet all requirements",
  );

export const loginSchema = z.object({
  email: emailSchema,
  // S1-S13: bcrypt DoS prevention — reject payloads above the 72-byte truncation limit
  password: z.string().min(1, "Password is required").max(72),
});

export const signUpSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password").max(72),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const updatePasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password").max(72),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const changePasswordWithCurrentSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").max(72),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password").max(72),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((d) => d.currentPassword !== d.password, {
    message: "New password must be different from current password",
    path: ["password"],
  });

export const changeEmailWithCurrentSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  email: emailSchema,
});

export type LoginValues = z.infer<typeof loginSchema>;
export type SignUpValues = z.infer<typeof signUpSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type UpdatePasswordValues = z.infer<typeof updatePasswordSchema>;
export type ChangePasswordWithCurrentValues = z.infer<typeof changePasswordWithCurrentSchema>;
export type ChangeEmailWithCurrentValues = z.infer<typeof changeEmailWithCurrentSchema>;

// Canonical input type aliases (used by mobile and other consumers)
export type LoginInput = LoginValues;
export type SignUpInput = SignUpValues;
export type ForgotPasswordInput = ForgotPasswordValues;
export type UpdatePasswordInput = UpdatePasswordValues;
