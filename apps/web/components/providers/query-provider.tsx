"use client";

import { QueryClient, QueryCache, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useState } from "react";
import { CACHE_TIERS } from "@pareto/hooks";
import { reportError } from "@/lib/observability";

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
          // Global error handler: all query failures surface here once, regardless
          // of which hook triggered them. Avoids per-hook meta.errorHandler
          // boilerplate which was removed in React Query v5 (now a no-op).
          onError: (error, query) => {
            reportError(error, {
              context: "react-query",
              queryKey: JSON.stringify(query.queryKey),
            });
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: CACHE_TIERS.STANDARD,
            gcTime: CACHE_TIERS.GC,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {ReactQueryDevtools && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}

export { QueryProvider };
