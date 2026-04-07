"use client";

import { useReportBoundaryError } from "@/lib/hooks/use-report-boundary-error";
import { ErrorState } from "@/components/error-state";

/**
 * Detect stale-deploy chunk errors (e.g. user on old JS bundle after a deploy).
 * These manifest as ChunkLoadError or "Loading chunk ... failed" messages.
 */
function isChunkError(error: Error): boolean {
  return (
    error.name === "ChunkLoadError" ||
    /loading chunk [\w.]+ failed/i.test(error.message) ||
    /dynamically imported module/i.test(error.message)
  );
}

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useReportBoundaryError(error);

  if (isChunkError(error)) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center">
        <ErrorState
          title="App updated"
          description="A new version is available. Please refresh the page."
          onRetry={() => window.location.reload()}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center">
      <ErrorState onRetry={reset} />
    </div>
  );
}
