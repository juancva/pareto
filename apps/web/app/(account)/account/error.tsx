"use client";

import { useReportBoundaryError } from "@/lib/hooks/use-report-boundary-error";
import { ErrorState } from "@/components/error-state";

export default function AccountError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const description = useReportBoundaryError(error);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-16">
      <ErrorState
        title="We couldn't load your account settings"
        description={description}
        onRetry={retry}
      />
    </div>
  );
}
