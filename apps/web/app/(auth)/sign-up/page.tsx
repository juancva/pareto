import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { getShownVersions } from "@/lib/legal/published-documents";

export const metadata: Metadata = { title: "Sign up" };

export default async function Page() {
  const shownVersions = await getShownVersions();

  return (
    <Suspense fallback={<AuthFormSkeleton variant="signup" />}>
      <SignUpForm shownVersions={shownVersions} />
    </Suspense>
  );
}
