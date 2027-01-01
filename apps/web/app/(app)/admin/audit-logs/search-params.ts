import { parseAsIsoDateTime, parseAsStringLiteral, type inferParserType } from "nuqs/server";
import type { AuditLogParams } from "@repo/hooks";
import { AUDIT_ACTION_OPTIONS, ENTITY_TYPE_OPTIONS } from "@/lib/audit/types";
import { parseAsPage, parseAsPageSize } from "@/lib/data-table/page-size";

export const adminAuditLogsSearchParams = {
  action: parseAsStringLiteral(AUDIT_ACTION_OPTIONS.map(({ value }) => value)),
  "entity-type": parseAsStringLiteral(ENTITY_TYPE_OPTIONS.map(({ value }) => value)),
  "date-from": parseAsIsoDateTime,
  "date-to": parseAsIsoDateTime,
  page: parseAsPage,
  "page-size": parseAsPageSize,
};

type AdminAuditLogsUrlState = inferParserType<typeof adminAuditLogsSearchParams>;

export function toAdminAuditLogsParams(
  state: AdminAuditLogsUrlState,
  search: string | null,
): AuditLogParams {
  return {
    cursor: null,
    pageSize: state["page-size"],
    search,
    action: state.action,
    entityType: state["entity-type"],
    dateFrom: state["date-from"]?.toISOString() ?? null,
    dateTo: state["date-to"]?.toISOString() ?? null,
  };
}
