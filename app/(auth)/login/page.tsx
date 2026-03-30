import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { AuthSplitLayout } from "@/components/auth-split-layout";

export const metadata: Metadata = { title: "Login" };

export default function Page() {
  return (
    <AuthSplitLayout>
      <Suspense fallback={<AuthFormSkeleton noCard />}>
        <LoginForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
