"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/observability";

/** Reports an error boundary error to observability. Use in error.tsx files. */
export function useReportBoundaryError(error: Error & { digest?: string }) {
  useEffect(() => {
    reportError(error, { source: "error-boundary", digest: error.digest });
  }, [error]);
}
