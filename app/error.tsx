"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/observability";
import { ErrorState } from "@/components/error-state";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error, { source: "error-boundary", digest: error.digest });
  }, [error]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center">
      <ErrorState onRetry={reset} />
    </div>
  );
}
