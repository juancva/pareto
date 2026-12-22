"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/observability";

export function useReportBoundaryError(error: Error & { digest?: string }) {
  useEffect(() => {
    reportError(error, { source: "error-boundary", digest: error.digest });
  }, [error]);
}
