import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthStep } from "@/components/auth/auth-step";
import { Button } from "@/components/ui/button";
import { ERROR_TEXT, type AppErrorCode } from "@repo/db/errors";
import { ErrorState } from "@/components/error-state";

export const metadata: Metadata = { title: "Error" };

const CODE_BY_REASON = new Map<string, AppErrorCode>([
  ["access_denied", "access_denied"],
  ["otp_expired", "link_expired"],
  ["otp-failed", "link_expired"],
  ["oauth-failed", "oauth_failed"],
  ["signup_disabled", "sign_up_closed"],
  ["invalid-params", "link_incomplete"],
  ["rate-limited", "rate_limited"],
  ["unavailable", "unavailable"],
]);

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string; error_code?: string }>;
}) {
  const params = await searchParams;
  const reason = params.reason ?? params.error_code ?? params.error ?? "";
  const code = CODE_BY_REASON.get(reason) ?? "unexpected";

  return <ErrorState title="Sorry, something went wrong" description={ERROR_TEXT[code]} />;
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string; error_code?: string }>;
}) {
  return (
    <AuthStep title="Error" isTitleHidden>
      <Suspense>
        <ErrorContent searchParams={searchParams} />
      </Suspense>
      <Button asChild variant="outline" className="w-full">
        <Link href="/login">Back to login</Link>
      </Button>
    </AuthStep>
  );
}
