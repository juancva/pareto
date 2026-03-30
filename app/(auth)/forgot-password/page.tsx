import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";

export const metadata: Metadata = { title: "Forgot Password" };

export default function Page() {
  return (
    <div className="flex min-h-svh items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Suspense fallback={<AuthFormSkeleton />}>
          <ForgotPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
