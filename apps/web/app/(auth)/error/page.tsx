import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/error-state";

export const metadata: Metadata = { title: "Error" };

const ERROR_MESSAGES: Record<string, string> = {
  "Email link is invalid or has expired": "Your link has expired. Please request a new one.",
  access_denied: "Access was denied. Please try signing in again.",
  otp_expired: "Your confirmation link has expired. Please request a new one.",
  "otp-failed": "Your confirmation link is invalid or has expired. Please request a new one.",
  "oauth-failed": "Authentication failed. Please try signing in again.",
  "invalid-params":
    "The link you followed is missing required parameters. Please request a new one.",
  server_error: "A server error occurred. Please try again.",
};

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string; error_code?: string }>;
}) {
  const params = await searchParams;
  const code = params?.reason ?? params?.error_code ?? params?.error;
  const message =
    (code ? ERROR_MESSAGES[code] : undefined) ?? "An unexpected error occurred. Please try again.";

  return <ErrorState title="Sorry, something went wrong" description={message} />;
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string; error_code?: string }>;
}) {
  return (
    // Intentional divergence from AuthSplitLayout: the error page is a terminal
    // dead-end (no form to complete), so it uses a centered single card instead
    // of the split panel the interactive auth pages share. Not an oversight.
    <div className="flex min-h-svh items-center justify-center p-6 md:p-10">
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
