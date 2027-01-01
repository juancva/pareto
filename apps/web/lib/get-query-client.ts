import "server-only";

import { cache } from "react";
import { QueryCache, QueryClient } from "@tanstack/react-query";
import { errorDetail, toAppError } from "@repo/db/errors";
import { ALERTED_BY_THE_SERVER } from "@/lib/actions/types";
import { logError } from "@/lib/logging";
import { defaultQueryOptions } from "./query-defaults";

function makeQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, { meta }) => {
        const { message, providerCode } = errorDetail(error);
        const { code } = toAppError(error);
        void logError(
          "server.prefetch",
          message,
          { read: meta?.read, code, providerCode },
          { alert: ALERTED_BY_THE_SERVER.has(code) },
        );
      },
    }),
    defaultOptions: defaultQueryOptions,
  });
}

export const getQueryClient = cache(makeQueryClient);
