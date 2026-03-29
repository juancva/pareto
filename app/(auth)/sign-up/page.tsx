import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpForm } from "@/components/sign-up-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";

export const metadata: Metadata = { title: "Sign Up" };

export default function Page() {
  return (
    <Suspense fallback={<AuthFormSkeleton variant="signup" />}>
      <SignUpForm />
    </Suspense>
  );
}
