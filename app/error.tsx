"use client";

import { useReportBoundaryError } from "@/lib/hooks/use-report-boundary-error";
import { ErrorState } from "@/components/error-state";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportBoundaryError(error);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center">
      <ErrorState onRetry={reset} />
    </div>
  );
}
