"use client";

import { QueryClient, QueryCache, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useForgetPreviousAccount } from "@/lib/auth/use-forget-previous-account";
import { defaultQueryOptions } from "@/lib/query-defaults";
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
          onError: (error, query) => {
            reportError(error, {
              context: "react-query",
              queryKey: query.queryKey,
              queryHash: query.queryHash,
            });
          },
        }),
        defaultOptions: defaultQueryOptions,
      }),
  );
  useForgetPreviousAccount(queryClient);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {ReactQueryDevtools && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}

export { QueryProvider };
