import type { inferParserType } from "nuqs/server";
import type { WorkspaceMembersParams } from "@repo/hooks";
import { parseAsPage, parseAsPageSize } from "@/lib/data-table/page-size";

export const membersSearchParams = {
  page: parseAsPage,
  "page-size": parseAsPageSize,
};

export const pendingInvitationsSearchParams = {
  "pending-page": parseAsPage,
  "pending-page-size": parseAsPageSize,
};

export function toMembersParams(
  state: inferParserType<typeof membersSearchParams>,
  search: string,
): WorkspaceMembersParams {
  return { page: state.page, pageSize: state["page-size"], search };
}
