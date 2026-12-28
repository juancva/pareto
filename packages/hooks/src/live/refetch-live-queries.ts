import type { Query, QueryClient } from "@tanstack/react-query";

type QueryFilter = (query: Query) => boolean;

export function createLiveRefetch(queryClient: QueryClient) {
  const queriesToReadAgain = new Set<Query>();

  const refetch = (filter: QueryFilter) => queryClient.invalidateQueries({ predicate: filter });

  const refetchAfterCurrentRead = async (query: Query) => {
    if (queriesToReadAgain.has(query)) return;
    queriesToReadAgain.add(query);
    await query.promise?.catch(() => undefined);
    queriesToReadAgain.delete(query);
    await refetch((candidate) => candidate === query);
  };

  return async (isAffected: QueryFilter): Promise<void> => {
    const isReading: QueryFilter = (query) => query.state.fetchStatus !== "idle";
    const reading = queryClient
      .getQueryCache()
      .findAll({ predicate: (query) => isAffected(query) && isReading(query) });
    await Promise.all([
      refetch((query) => isAffected(query) && !isReading(query)),
      ...reading.map(refetchAfterCurrentRead),
    ]);
  };
}
