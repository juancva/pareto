import type { Metadata } from "next";
import { Suspense } from "react";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

export const metadata: Metadata = { title: "Reset password" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; recovery?: string }>;
}) {
  // WHY: @supabase/ssr strips ?code= in the browser before the form can read it.
  const { code, recovery } = await searchParams;
  const cameViaRecovery = Boolean(code || recovery);

  return (
    <AuthSplitLayout>
      <Suspense fallback={<AuthFormSkeleton />}>
        <UpdatePasswordForm cameViaRecovery={cameViaRecovery} />
      </Suspense>
    </AuthSplitLayout>
  );
}
