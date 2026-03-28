"use client";

import { useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { reportError } from "@/lib/observability";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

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
      <Alert variant="destructive" className="max-w-md">
        <AlertCircle className="size-4" />
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription>
          An unexpected error occurred. Please try again.
        </AlertDescription>
        <Button onClick={reset} size="sm" className="mt-3">
          Try again
        </Button>
      </Alert>
    </div>
  );
}
