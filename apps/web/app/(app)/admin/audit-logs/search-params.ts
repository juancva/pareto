import {
  parseAsString,
  parseAsInteger,
  parseAsIsoDateTime,
  type inferParserType,
} from "nuqs/server";
import { ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE, type AuditLogParams } from "@repo/hooks";

import { parsePublicId } from "@repo/utils";

export const adminAuditLogsSearchParams = {
  search: parseAsString,
  "user-id": parseAsString,
  action: parseAsString,
  "entity-type": parseAsString,
  "date-from": parseAsIsoDateTime,
  "date-to": parseAsIsoDateTime,
  "page-size": parseAsInteger.withDefault(ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE),
};

type AdminAuditLogsUrlState = inferParserType<typeof adminAuditLogsSearchParams>;

export function toAdminAuditLogsParams(state: AdminAuditLogsUrlState): AuditLogParams | null {
  const user = parsePublicId("user", state["user-id"] ?? "");
  if (state["user-id"] !== null && !user) return null;
  return {
    cursor: null,
    pageSize: state["page-size"],
    search: state.search,
    userId: user?.id ?? null,
    userPublicId: user?.publicId ?? null,
    action: state.action,
    entityType: state["entity-type"],
    dateFrom: state["date-from"]?.toISOString() ?? null,
    dateTo: state["date-to"]?.toISOString() ?? null,
  };
}
