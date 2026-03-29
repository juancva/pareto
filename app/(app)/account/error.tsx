"use client";

import { useReportBoundaryError } from "@/lib/hooks/use-report-boundary-error";
import { ErrorState } from "@/components/error-state";

export default function AccountError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportBoundaryError(error);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-16">
      <ErrorState
        description="We couldn't load your account settings. This is usually temporary."
        onRetry={reset}
      />
    </div>
  );
}
