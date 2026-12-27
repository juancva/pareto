import { cache } from "react";
import { QueryClient, defaultShouldDehydrateQuery, isServer } from "@tanstack/react-query";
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

const getServerQueryClient = cache(makeQueryClient);

let browserQueryClient: QueryClient | undefined;

function getBrowserQueryClient(): QueryClient {
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
  }
  return browserQueryClient;
}

export function getQueryClient(): QueryClient {
  return isServer ? getServerQueryClient() : getBrowserQueryClient();
}
