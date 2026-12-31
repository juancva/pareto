"use client";

import type { ReactNode } from "react";
import { errorText } from "@repo/db/errors";

import { useConnectionRetry } from "@/components/connection-notice";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";

type Refetch = (options?: { cancelRefetch?: boolean }) => unknown;

interface LoadedContentProps {
  name: string;
  query: { data: unknown; error: Error | null; isFetching: boolean; refetch: Refetch };
  children: ReactNode;
}

export function LoadedContent({ name, query, children }: LoadedContentProps) {
  const { data, error, isFetching, refetch } = query;
  const isInHeader = useConnectionRetry(
    data !== undefined && error,
    () => void refetch({ cancelRefetch: false }),
  );
  const notice = isInHeader ? null : error;

  if (error && data === undefined) {
    return (
      <ErrorState
        title={`Could not load ${name}`}
        description={errorText(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <>
      <div
        className={
          notice
            ? "flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-2"
            : "contents"
        }
      >
        <p
          role="status"
          className={notice ? "text-muted-foreground min-w-0 flex-1 text-sm" : "sr-only"}
        >
          {notice && `Could not refresh ${name}. ${errorText(notice)}`}
        </p>
        {notice && (
          <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
            Try again
          </Button>
        )}
      </div>
      {children}
    </>
  );
}
