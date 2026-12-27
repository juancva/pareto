import { parseAsInteger, parseAsString, type inferParserType } from "nuqs/server";
import type { OrganizationMembersParams } from "@repo/hooks";

export const membersSearchParams = {
  search: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
  "page-size": parseAsInteger.withDefault(10),
};

export function toMembersParams(
  state: inferParserType<typeof membersSearchParams>,
): OrganizationMembersParams {
  return { page: state.page, pageSize: state["page-size"], search: state.search };
}
