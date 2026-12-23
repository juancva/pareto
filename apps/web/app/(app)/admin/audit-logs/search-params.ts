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

export function toAdminAuditLogsParams(state: AdminAuditLogsUrlState): AuditLogParams {
  return {
    cursor: null,
    pageSize: state["page-size"],
    search: state.search?.trim() ?? null,
    userId: state["user-id"],
    action: state.action,
    entityType: state["entity-type"],
    dateFrom: state["date-from"],
    dateTo: state["date-to"],
  };
}
