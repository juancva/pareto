import { parseAsString, parseAsInteger, type inferParserType } from "nuqs/server";
import { ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE, type AuditLogParams } from "@repo/hooks";

import { parsePublicId } from "@repo/utils";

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

export function toAdminAuditLogsParams(state: AdminAuditLogsUrlState): AuditLogParams | null {
  const searchUser = state.search?.startsWith("user_")
    ? parsePublicId("user", state.search)?.id
    : null;
  const filterUser = parsePublicId("user", state["user-id"] ?? "")?.id ?? null;
  if (state["user-id"] !== null && !filterUser) return null;
  return {
    cursor: null,
    pageSize: state["page-size"],
    search: searchUser && !filterUser ? null : state.search,
    userId: filterUser ?? searchUser,
    action: state.action,
    entityType: state["entity-type"],
    dateFrom: state["date-from"],
    dateTo: state["date-to"],
  };
}
