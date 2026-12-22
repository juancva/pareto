import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ERROR_TEXT, type AppErrorCode } from "@repo/db/errors";
import { ResendConfirmationForm } from "@/components/auth/resend-confirmation-form";
import { ErrorState } from "@/components/error-state";
import { LegalPagesRefresh } from "@/components/realtime/legal-pages-refresh";
import { getShownVersions } from "@/lib/legal/published-documents";

export const metadata: Metadata = { title: "Error" };

async function ResendConfirmation() {
  const asksForTerms = (await getShownVersions()) !== null;
  return <ResendConfirmationForm asksForTerms={asksForTerms} />;
}

const CODE_BY_REASON = new Map<string, AppErrorCode>([
  ["access_denied", "access_denied"],
  ["otp_expired", "link_expired"],
  ["otp-failed", "link_expired"],
  ["confirmation-expired", "link_expired"],
  ["oauth-failed", "oauth_failed"],
  ["invalid-params", "link_incomplete"],
]);

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string; error_code?: string }>;
}) {
  const params = await searchParams;
  const reason = params.reason ?? params.error_code ?? params.error ?? "";
  const code = CODE_BY_REASON.get(reason) ?? "unexpected";

  return (
    <>
      <ErrorState title="Sorry, something went wrong" description={ERROR_TEXT[code]} />
      {reason === "confirmation-expired" && <ResendConfirmation />}
    </>
  );
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string; error_code?: string }>;
}) {
  return (
    <div className="flex min-h-svh items-center justify-center p-6 md:p-10">
      <LegalPagesRefresh />
      <div className="w-full max-w-sm">
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <h1 className="sr-only">Error</h1>
            <Suspense>
              <ErrorContent searchParams={searchParams} />
            </Suspense>
            <Button asChild variant="outline" className="w-full">
              <Link href="/login">Back to login</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
