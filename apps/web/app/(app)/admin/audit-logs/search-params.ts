/**
 * URL state SSoT for the admin audit logs table.
 *
 * The SAME nuqs parser map drives the client (`useQueryStates`) and the server
 * (`createLoader` in page.tsx). Sharing the parsers guarantees the server
 * prefetch derives the exact same filter values the client does, so the
 * React Query queryKey matches and hydration is a no-op. NO "use client".
 *
 * The cursor is NOT a URL param: it lives in React state for Previous/Next
 * navigation. A server prefetch always targets the first page (cursor null),
 * which is the cursor the table mounts with, so the keys match.
 */
import { parseAsString, parseAsInteger, type inferParserType } from "nuqs/server";
import type { AuditLogParams } from "@pareto/hooks";

export const adminAuditLogsSearchParams = {
  search: parseAsString,
  "user-id": parseAsString,
  action: parseAsString,
  "entity-type": parseAsString,
  "date-from": parseAsString,
  "date-to": parseAsString,
  "page-size": parseAsInteger.withDefault(10),
};

type AdminAuditLogsUrlState = inferParserType<typeof adminAuditLogsSearchParams>;

/** Maps the nuqs URL state (kebab-case keys) to the camelCase hook params for
 *  the first page (cursor null). The client passes its own cursor from state. */
export function toAdminAuditLogsParams(state: AdminAuditLogsUrlState): AuditLogParams {
  return {
    cursor: null,
    pageSize: state["page-size"],
    search: state.search,
    userId: state["user-id"],
    action: state.action,
    entityType: state["entity-type"],
    dateFrom: state["date-from"],
    dateTo: state["date-to"],
  };
}
