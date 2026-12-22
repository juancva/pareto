"use client";

import { useEffect, useMemo } from "react";
import { AppError, errorText, toAppError } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";

export function useReportBoundaryError(error: Error & { digest?: string }): string {
  const failure = useMemo(
    () =>
      error.digest
        ? new AppError("unexpected", { cause: error, reference: error.digest })
        : toAppError(error),
    [error],
  );

  useEffect(() => {
    reportFailure("error-boundary", failure);
  }, [failure]);

  return errorText(failure);
}
