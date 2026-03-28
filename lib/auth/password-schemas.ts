import { z } from "zod/v4";
import { PASSWORD_RULES } from "@/lib/auth/validate-password";

export const emailSchema = z.email("Please enter a valid email").min(1, "Email is required");

export const passwordSchema = z
  .string()
  .min(1, "Password is required")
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

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const updatePasswordSchema = z.object({
  password: passwordSchema,
});

export type LoginValues = z.infer<typeof loginSchema>;
export type SignUpValues = z.infer<typeof signUpSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type UpdatePasswordValues = z.infer<typeof updatePasswordSchema>;
