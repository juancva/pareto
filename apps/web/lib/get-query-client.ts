import "server-only";

import { cache } from "react";
import { QueryClient, defaultShouldDehydrateQuery } from "@tanstack/react-query";
import { defaultQueryOptions } from "./query-defaults";

function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      ...defaultQueryOptions,
      dehydrate: {
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === "pending",
      },
    },
  });
}

export const getQueryClient = cache(makeQueryClient);
