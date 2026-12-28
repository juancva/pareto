import {
  parseAsString,
  parseAsInteger,
  parseAsIsoDateTime,
  type inferParserType,
} from "nuqs/server";
import { ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE, type AuditLogParams } from "@repo/hooks";

export const adminAuditLogsSearchParams = {
  search: parseAsString,
  action: parseAsString,
  "entity-type": parseAsString,
  "date-from": parseAsIsoDateTime,
  "date-to": parseAsIsoDateTime,
  "page-size": parseAsInteger.withDefault(ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE),
};

type AdminAuditLogsUrlState = inferParserType<typeof adminAuditLogsSearchParams>;

export function toAdminAuditLogsParams(state: AdminAuditLogsUrlState): AuditLogParams {
  return {
    cursor: null,
    pageSize: state["page-size"],
    search: state.search,
    action: state.action,
    entityType: state["entity-type"],
    dateFrom: state["date-from"]?.toISOString() ?? null,
    dateTo: state["date-to"]?.toISOString() ?? null,
  };
}
