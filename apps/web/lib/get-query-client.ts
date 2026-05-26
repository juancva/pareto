/**
 * Canonical TanStack Query App Router pattern.
 *
 * Server: React cache() ensures one QueryClient is shared across all Server
 * Components in the same request (deduplicates prefetch calls).
 * Browser: module-level singleton (created once per tab lifetime).
 *
 * The dehydrate shouldDehydrateQuery override also includes "pending" queries
 * so that Suspense boundaries streaming in can be hydrated immediately.
 *
 * Reference: https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr
 */
import { cache } from "react";
import { QueryClient, defaultShouldDehydrateQuery, isServer } from "@tanstack/react-query";
import { defaultQueryOptions } from "./query-defaults";

function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      ...defaultQueryOptions,
      dehydrate: {
        // Include pending queries so Suspense boundaries get hydrated data.
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === "pending",
      },
    },
  });
}

// Server: React cache() wraps makeQueryClient so the same instance is reused
// across all Server Component renders within a single request.
const getServerQueryClient = cache(makeQueryClient);

// Browser: lazy module-level singleton (never recreated on re-renders).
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
