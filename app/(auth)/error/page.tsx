import { Suspense } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/error-state";

const ERROR_MESSAGES: Record<string, string> = {
  "Email link is invalid or has expired":
    "Your link has expired. Please request a new one.",
  access_denied: "Access was denied. Please try signing in again.",
  otp_expired:
    "Your confirmation link has expired. Please request a new one.",
  server_error: "A server error occurred. Please try again.",
};

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error: string }>;
}) {
  const params = await searchParams;
  const message =
    ERROR_MESSAGES[params?.error] ??
    "An unexpected error occurred. Please try again.";

  return <ErrorState title="Sorry, something went wrong" description={message} />;
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error: string }>;
}) {
  return (
    <div className="flex flex-col gap-6 items-center">
      <Suspense>
        <ErrorContent searchParams={searchParams} />
      </Suspense>
      <Link
        href="/login"
        className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Back to login
      </Link>
    </div>
  );
}
