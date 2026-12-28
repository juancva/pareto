import { parseAsString, parseAsIsoDateTime, type inferParserType } from "nuqs/server";
import type { AuditLogParams } from "@repo/hooks";
import { parseAsPageSize } from "@/lib/data-table/page-size";

export const adminAuditLogsSearchParams = {
  search: parseAsString,
  action: parseAsString,
  "entity-type": parseAsString,
  "date-from": parseAsIsoDateTime,
  "date-to": parseAsIsoDateTime,
  "page-size": parseAsPageSize,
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
