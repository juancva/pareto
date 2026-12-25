"use client";

import { useEffect, useMemo } from "react";
import { errorText } from "@repo/db/errors";
import { failureOf, reportFailure } from "@/lib/errors/report-failure";

export function useReportBoundaryError(error: Error & { digest?: string }): string {
  const failure = useMemo(() => failureOf(error), [error]);

  useEffect(() => {
    reportFailure("error-boundary", failure);
  }, [failure]);

  return errorText(failure);
}
