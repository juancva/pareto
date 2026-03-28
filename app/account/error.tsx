"use client";

import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function AccountError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex-1 w-full max-w-2xl mx-auto flex flex-col items-center justify-center py-16 px-4">
      <Alert variant="destructive" className="max-w-md">
        <AlertCircle className="size-4" />
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription>
          We couldn&apos;t load your account settings. This is usually temporary.
        </AlertDescription>
        <Button onClick={reset} variant="outline" size="sm" className="mt-3">
          Try again
        </Button>
      </Alert>
    </div>
  );
}
