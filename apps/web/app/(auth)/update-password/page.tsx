import type { Metadata } from "next";
import { Suspense } from "react";
import { UpdatePasswordForm } from "@/components/update-password-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { AuthSplitLayout } from "@/components/auth-split-layout";

export const metadata: Metadata = { title: "Reset password" };

export default function Page() {
  return (
    <AuthSplitLayout>
      <Suspense fallback={<AuthFormSkeleton />}>
        <UpdatePasswordForm />
      </Suspense>
    </AuthSplitLayout>
  );
}
