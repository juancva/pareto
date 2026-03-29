import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";

export const metadata: Metadata = { title: "Forgot Password" };

export default function Page() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
