import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";

export default function Page() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
