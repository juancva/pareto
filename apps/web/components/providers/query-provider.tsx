"use client";

import { QueryClient, QueryCache, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { LiveUpdates } from "@repo/hooks";
import { useState } from "react";
import { useForgetPreviousUser } from "@/lib/auth/use-forget-previous-user";
import { defaultQueryOptions } from "@/lib/query-defaults";
import { reportFailure } from "@/lib/errors/report-failure";

const ReactQueryDevtools =
  process.env.NODE_ENV === "development"
    ? dynamic(
        () => import("@tanstack/react-query-devtools").then((mod) => mod.ReactQueryDevtools),
        { ssr: false },
      )
    : null;

function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error, query) => {
            reportFailure("react-query", error, {
              queryKey: query.queryKey,
              queryHash: query.queryHash,
            });
          },
        }),
        defaultOptions: defaultQueryOptions,
      }),
  );
  useForgetPreviousUser(queryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <LiveUpdates />
      {children}
      {ReactQueryDevtools && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}

export { QueryProvider };
