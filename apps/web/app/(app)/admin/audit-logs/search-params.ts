// NO "use client": imported by both the Server Component page (createLoader) and
// the client table (useQueryStates), so the prefetch and client queryKeys match.
// Per .claude/skills/project-standards/reference/data-fetching.md (shape-match).
import { parseAsString, parseAsInteger, type inferParserType } from "nuqs/server";
import { ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE, type AuditLogParams } from "@repo/hooks";

export const adminAuditLogsSearchParams = {
  search: parseAsString,
  "user-id": parseAsString,
  action: parseAsString,
  "entity-type": parseAsString,
  "date-from": parseAsString,
  "date-to": parseAsString,
  "page-size": parseAsInteger.withDefault(ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE),
};

type AdminAuditLogsUrlState = inferParserType<typeof adminAuditLogsSearchParams>;

/** Maps the nuqs URL state to AuditLogParams for the first page (cursor null).
 *  The cursor is not a URL param: the client manages Previous/Next via React
 *  state, and a server prefetch always targets the first page the table mounts. */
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
