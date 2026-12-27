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

export function toAdminAuditLogsParams(state: AdminAuditLogsUrlState): AuditLogParams {
  const searchUser = state.search?.startsWith("user_") ? parsePublicId("user", state.search) : null;
  return {
    cursor: null,
    pageSize: state["page-size"],
    search: searchUser && !state["user-id"] ? null : state.search,
    userId: decodeUserFilter(state["user-id"]) ?? searchUser,
    action: state.action,
    entityType: state["entity-type"],
    dateFrom: state["date-from"],
    dateTo: state["date-to"],
  };
}

function decodeUserFilter(value: string | null): string | null {
  if (value === null) return null;
  return parsePublicId("user", value) ?? value;
}
