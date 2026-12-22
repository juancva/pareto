"use client";

import { useEffect, useMemo } from "react";
import { AppError, errorText, isErrorCode, toAppError } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";

function failureOf(error: Error & { digest?: string }): AppError {
  const { digest } = error;
  if (!digest) return toAppError(error);
  return isErrorCode(digest)
    ? new AppError(digest, { cause: error })
    : new AppError("unexpected", { cause: error, reference: digest });
}

export function useReportBoundaryError(error: Error & { digest?: string }): string {
  const failure = useMemo(() => failureOf(error), [error]);

  useEffect(() => {
    reportFailure("error-boundary", failure);
  }, [failure]);

  return errorText(failure);
}
