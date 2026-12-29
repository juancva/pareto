"use client";

import type { ReactNode } from "react";
import { errorText } from "@repo/db/errors";

import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";

interface LoadedContentProps {
  name: string;
  query: { data: unknown; error: Error | null; isFetching: boolean; refetch: () => unknown };
  children: ReactNode;
}

export function LoadedContent({ name, query, children }: LoadedContentProps) {
  const { data, error, isFetching, refetch } = query;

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
          error
            ? "flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-2"
            : "contents"
        }
      >
        <p
          role="status"
          className={error ? "text-muted-foreground min-w-0 flex-1 text-sm" : "sr-only"}
        >
          {error && `Could not refresh ${name}. ${errorText(error)}`}
        </p>
        {error && (
          <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
            Try again
          </Button>
        )}
      </div>
      {children}
    </>
  );
}
