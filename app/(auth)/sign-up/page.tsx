import { Suspense } from "react";
import { SignUpForm } from "@/components/sign-up-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";

export default function Page() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <SignUpForm />
    </Suspense>
  );
}
