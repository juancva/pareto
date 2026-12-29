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

export const passwordSchema = z
  .string()
  .min(1, "Password is required")
  .max(72, "Password must be 72 characters or fewer")
  .refine(
    (p) => PASSWORD_RULES.every((r) => r.regex.test(p)),
    "Password does not meet all requirements",
  );

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required"),
});

export const signUpSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const signUpCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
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

export const changePasswordWithCurrentSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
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
export type SignUpCodeValues = z.infer<typeof signUpCodeSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type UpdatePasswordValues = z.infer<typeof updatePasswordSchema>;
export type ChangePasswordWithCurrentValues = z.infer<typeof changePasswordWithCurrentSchema>;
export type ChangeEmailWithCurrentValues = z.infer<typeof changeEmailWithCurrentSchema>;
