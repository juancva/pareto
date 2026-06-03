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
  // Capture the recovery signal server-side, where the URL is intact. On the
  // client, @supabase/ssr strips ?code= during detectSessionInUrl before the
  // form can read it, and a recovery arrival is otherwise indistinguishable from
  // an already-logged-in user (both emit INITIAL_SESSION-with-session). This prop
  // is the only reliable way to tell "arrived to reset" from "already signed in".
  //   - code:     PKCE/hash recovery arrivals carry ?code=.
  //   - recovery: token_hash recovery goes through /confirm (server-side verifyOtp),
  //               which lands here with ?recovery=1 (no ?code, session in cookie).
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
