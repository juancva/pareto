import "server-only";

import { cache } from "react";
import { QueryCache, QueryClient } from "@tanstack/react-query";
import { logFailure } from "@/lib/errors/log-failure";
import { defaultQueryOptions } from "./query-defaults";

function makeQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, { meta }) => logFailure("server.prefetch", error, { read: meta?.read }),
    }),
    defaultOptions: defaultQueryOptions,
  });
}

export const getQueryClient = cache(makeQueryClient);
