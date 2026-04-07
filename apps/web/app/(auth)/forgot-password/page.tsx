import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { AuthSplitLayout } from "@/components/auth-split-layout";

export const metadata: Metadata = { title: "Forgot password" };

export default function Page() {
  return (
    <AuthSplitLayout>
      <Suspense fallback={<AuthFormSkeleton />}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
