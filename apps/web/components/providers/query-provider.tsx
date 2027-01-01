"use client";

import { MutationCache, QueryClient, QueryCache, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { LiveUpdates } from "@repo/hooks";
import { useState } from "react";
import { useIsLeavingAsAnotherUser } from "@/lib/auth/leave-as-another-user";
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
            reportFailure("react-query", error, { read: query.meta?.read });
          },
        }),
        mutationCache: new MutationCache({
          onError: (error, _variables, _onMutateResult, { options }) => {
            if (options.onError) return;
            reportFailure("react-query.mutation", error, { mutationKey: options.mutationKey });
          },
        }),
        defaultOptions: defaultQueryOptions,
      }),
  );
  useForgetPreviousUser(queryClient);
  const isLeaving = useIsLeavingAsAnotherUser();

  return (
    <QueryClientProvider client={queryClient}>
      {!isLeaving && <LiveUpdates />}
      {children}
      {ReactQueryDevtools && (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto w-fit max-sm:right-auto max-sm:left-20">
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="relative" />
        </div>
      )}
    </QueryClientProvider>
  );
}

export { QueryProvider };
