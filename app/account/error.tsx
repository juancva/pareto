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
    <div className="flex-1 w-full max-w-2xl mx-auto flex flex-col items-center justify-center py-16 px-4">
      <ErrorState
        description="We couldn't load your account settings. This is usually temporary."
        onRetry={reset}
      />
    </div>
  );
}
