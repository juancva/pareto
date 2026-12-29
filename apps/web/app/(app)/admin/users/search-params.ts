import {
  createLoader,
  parseAsInteger,
  parseAsStringLiteral,
  type inferParserType,
} from "nuqs/server";
import type { AdminUsersParams } from "@repo/hooks";
import { parseAsPageSize } from "@/lib/data-table/page-size";

export const SORT_FIELD_OF_COLUMN: Record<string, string> = {
  user: "first_name",
  role: "app_role",
  status: "is_active",
  joined: "created_at",
};

export const adminUsersSearchParams = {
  role: parseAsStringLiteral<string>(["admin", "standard"]),
  status: parseAsStringLiteral<string>(["active", "deactivated"]),
  page: parseAsInteger.withDefault(1),
  "page-size": parseAsPageSize,
  "sort-by": parseAsStringLiteral<string>(Object.values(SORT_FIELD_OF_COLUMN)).withDefault(
    "created_at",
  ),
  "sort-dir": parseAsStringLiteral(["asc", "desc"]).withDefault("desc"),
};

export const loadAdminUsersSearchParams = createLoader(adminUsersSearchParams);

type AdminUsersUrlState = inferParserType<typeof adminUsersSearchParams>;

export function toAdminUsersParams(state: AdminUsersUrlState, search: string): AdminUsersParams {
  return {
    page: state.page,
    pageSize: state["page-size"],
    search,
    role: state.role,
    status: state.status,
    sortBy: state["sort-by"],
    sortDir: state["sort-dir"],
  };
}
