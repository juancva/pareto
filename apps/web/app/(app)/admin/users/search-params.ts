import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  type inferParserType,
} from "nuqs/server";
import type { AdminUsersParams } from "@repo/hooks";

export const adminUsersSearchParams = {
  search: parseAsString.withDefault(""),
  role: parseAsStringLiteral<string>(["admin", "standard"]),
  status: parseAsStringLiteral<string>(["active", "deactivated"]),
  page: parseAsInteger.withDefault(1),
  "page-size": parseAsInteger.withDefault(10),
  "sort-by": parseAsString.withDefault("created_at"),
  "sort-dir": parseAsString.withDefault("desc"),
};

type AdminUsersUrlState = inferParserType<typeof adminUsersSearchParams>;

export function toAdminUsersParams(state: AdminUsersUrlState): AdminUsersParams {
  return {
    page: state.page,
    pageSize: state["page-size"],
    search: state.search.trim(),
    role: state.role,
    status: state.status,
    sortBy: state["sort-by"],
    sortDir: state["sort-dir"],
  };
}
