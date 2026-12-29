"use client";

import { useReportBoundaryError } from "@/lib/hooks/use-report-boundary-error";
import { ErrorState } from "@/components/error-state";

function isChunkError(error: Error): boolean {
  return (
    error.name === "ChunkLoadError" ||
    /loading chunk [\w.]+ failed/i.test(error.message) ||
    /dynamically imported module/i.test(error.message)
  );
}

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const description = useReportBoundaryError(error);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4">
      <h1 className="sr-only">Error</h1>
      {isChunkError(error) ? (
        <ErrorState
          title="App updated"
          description="A new version is available. Please refresh the page."
          onRetry={() => window.location.reload()}
        />
      ) : (
        <ErrorState description={description} onRetry={retry} />
      )}
    </div>
  );
}
