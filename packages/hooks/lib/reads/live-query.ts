import { keepPreviousData, queryOptions, type Query, type QueryKey } from "@tanstack/react-query";
import type { DbClient } from "@repo/db/types";
import { toAppError, type AppError } from "@repo/db/errors";
import type { Database } from "@repo/types/database";

import { READS, type ReadName } from "../../read-map.generated";

type Functions = Database["public"]["Functions"];
type LiveTable = (typeof READS)[ReadName]["tables"][number];

type ReadArgs<Args> = Record<never, never> extends Args ? { args?: Args } : { args: Args };

interface LiveQuery<Name extends ReadName, Data, Key extends QueryKey> {
  read: Name;
  queryKey: Key;
  staleTime: number;
  toData: (reply: Functions[Name]["Returns"] | null) => Data;
  toDataWhenRefused?: (error: AppError) => Data | undefined;
  keepPrevious?: boolean;
  enabled?: boolean;
}

export function liveQueryOptions<Name extends ReadName, Data, Key extends QueryKey>(
  client: DbClient,
  live: LiveQuery<Name, Data, Key> & ReadArgs<Functions[Name]["Args"]>,
) {
  const { read, args, queryKey, staleTime, toData, toDataWhenRefused } = live;

  return queryOptions({
    queryKey,
    queryFn: async (): Promise<Data> => {
      const { data, error } = await (args === undefined
        ? client.rpc(read)
        : client.rpc(read, args));
      if (!error) return toData(data);
      const failure = toAppError(error);
      const refusal = toDataWhenRefused?.(failure);
      if (refusal === undefined) throw failure;
      return refusal;
    },
    staleTime,
    enabled: live.enabled,
    placeholderData: live.keepPrevious ? keepPreviousData : undefined,
    refetchInterval: READS[read].refetchMs,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: { read },
  });
}

const tablesByRead = new Map<unknown, readonly LiveTable[]>(
  Object.entries(READS).map(([read, { tables }]) => [read, tables]),
);

const tablesOf = ({ meta }: Query) => tablesByRead.get(meta?.read);

export const isLive = (query: Query) => tablesOf(query) !== undefined;

export const usesAnyOf = (tables: ReadonlySet<unknown>) => (query: Query) =>
  tablesOf(query)?.some((table) => tables.has(table)) ?? false;
