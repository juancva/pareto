import type { ParetoClient } from "@repo/db/types";
import type { Database } from "@repo/types/database";

import { READS } from "./read-map.generated";
import { SERVER_READS } from "./server-read-names";

type Functions = Database["public"]["Functions"];

type ServerRead = (typeof SERVER_READS)[number];

export async function readForServerPage<Name extends ServerRead>(
  client: ParetoClient,
  read: Name,
  args?: Functions[Name]["Args"],
) {
  return args === undefined ? client.rpc(read) : client.rpc(read, args);
}

const tablesOnServerPages = new Set<unknown>(SERVER_READS.flatMap((read) => READS[read].tables));

export const isShownByServerPages = (table: unknown) => tablesOnServerPages.has(table);

export const SERVER_PAGE_REFRESH_MS = Math.min(
  ...SERVER_READS.map((read) => READS[read].refetchMs),
);
