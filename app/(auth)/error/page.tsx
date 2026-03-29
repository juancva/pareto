import { Suspense } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/error-state";

const ERROR_MESSAGES: Record<string, string> = {
  "Email link is invalid or has expired": "Your link has expired. Please request a new one.",
  access_denied: "Access was denied. Please try signing in again.",
  otp_expired: "Your confirmation link has expired. Please request a new one.",
  "otp-failed": "Your confirmation link is invalid or has expired. Please request a new one.",
  "invalid-params":
    "The link you followed is missing required parameters. Please request a new one.",
  server_error: "A server error occurred. Please try again.",
};

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const code = params?.reason ?? params?.error;
  const message =
    (code ? ERROR_MESSAGES[code] : undefined) ?? "An unexpected error occurred. Please try again.";

  return <ErrorState title="Sorry, something went wrong" description={message} />;
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reason?: string }>;
}) {
  return (
    <div className="flex flex-col items-center gap-6">
      <Suspense>
        <ErrorContent searchParams={searchParams} />
      </Suspense>
      <Link
        href="/login"
        className="text-muted-foreground hover:text-foreground text-sm underline underline-offset-4"
      >
        Back to login
      </Link>
    </div>
  );
}
