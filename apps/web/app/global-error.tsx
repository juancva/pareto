"use client";

import { ErrorState } from "@/components/error-state";
import { useReportBoundaryError } from "@/lib/hooks/use-report-boundary-error";
import "./globals.css";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const description = useReportBoundaryError(error);

  return (
    <html lang="en">
      <body className="bg-background text-foreground font-sans antialiased">
        <title>Something went wrong</title>
        <main className="flex min-h-dvh flex-col items-center justify-center p-6">
          <ErrorState description={description} onRetry={retry} />
        </main>
      </body>
    </html>
  );
}
