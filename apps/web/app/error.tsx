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

  if (isChunkError(error)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-4">
        <ErrorState
          title="App updated"
          description="A new version is available. Please refresh the page."
          onRetry={() => window.location.reload()}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4">
      <ErrorState description={description} onRetry={retry} />
    </div>
  );
}
