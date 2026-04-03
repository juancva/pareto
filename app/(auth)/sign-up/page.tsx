import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpForm } from "@/components/sign-up-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { AuthSplitLayout } from "@/components/auth-split-layout";

export const metadata: Metadata = { title: "Sign up" };

export default function Page() {
  return (
    <AuthSplitLayout>
      <Suspense fallback={<AuthFormSkeleton variant="signup" noCard />}>
        <SignUpForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
