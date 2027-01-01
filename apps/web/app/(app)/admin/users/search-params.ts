import { createLoader, parseAsStringLiteral, type inferParserType } from "nuqs/server";
import type { AdminUser, AdminUsersParams, AppInvitationsParams } from "@repo/hooks";
import { APP_ROLES } from "@repo/types/auth";
import { parseAsPage, parseAsPageSize } from "@/lib/data-table/page-size";
import { parseAsSortDirection } from "@/lib/data-table/sort-direction";

export const SORT_FIELD_OF_COLUMN = {
  user: "first_name",
  role: "app_role",
  status: "is_active",
  joined: "created_at",
} as const;

export const adminUsersSearchParams = {
  role: parseAsStringLiteral(APP_ROLES),
  status: parseAsStringLiteral(["active", "deactivated"]),
  page: parseAsPage,
  "page-size": parseAsPageSize,
  "sort-by": parseAsStringLiteral(Object.values(SORT_FIELD_OF_COLUMN)).withDefault("created_at"),
  "sort-dir": parseAsSortDirection,
};

export const appInvitationsSearchParams = {
  "pending-page": parseAsPage,
  "pending-page-size": parseAsPageSize,
};

export const loadAdminUsersSearchParams = createLoader({
  ...adminUsersSearchParams,
  ...appInvitationsSearchParams,
});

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

export const onlyThisUser = ({ publicId }: Pick<AdminUser, "publicId">): AdminUsersParams =>
  toAdminUsersParams(loadAdminUsersSearchParams({}), publicId);

export function toAppInvitationsParams(
  state: inferParserType<typeof appInvitationsSearchParams>,
  search: string,
): AppInvitationsParams {
  return { page: state["pending-page"], pageSize: state["pending-page-size"], search };
}

export const APP_INVITATIONS_COUNT_PARAMS = toAppInvitationsParams(
  {
    "pending-page": parseAsPage.defaultValue,
    "pending-page-size": parseAsPageSize.defaultValue,
  },
  "",
);
