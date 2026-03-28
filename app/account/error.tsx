"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/observability";
import { ErrorState } from "@/components/error-state";

export default function AccountError({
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
    <div className="flex-1 w-full max-w-2xl mx-auto flex flex-col items-center justify-center py-16 px-4">
      <ErrorState
        title="Something went wrong"
        description="We couldn't load your account settings. This is usually temporary."
        onRetry={reset}
      />
    </div>
  );
}
