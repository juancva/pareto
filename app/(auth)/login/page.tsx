import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";

export default function Page() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <LoginForm />
    </Suspense>
  );
}
