// NO "use client": imported by both the Server Component page (createLoader) and
// the client table (useQueryStates), so the prefetch and client queryKeys match.
// Per .claude/skills/project-standards/reference/data-fetching.md (shape-match).
import { parseAsString, parseAsInteger, type inferParserType } from "nuqs/server";
import type { AdminUsersParams } from "@repo/hooks";

export const adminUsersSearchParams = {
  search: parseAsString.withDefault(""),
  role: parseAsString,
  status: parseAsString,
  page: parseAsInteger.withDefault(1),
  "page-size": parseAsInteger.withDefault(10),
  "sort-by": parseAsString.withDefault("created_at"),
  "sort-dir": parseAsString.withDefault("desc"),
};

type AdminUsersUrlState = inferParserType<typeof adminUsersSearchParams>;

/** Maps the nuqs URL state (kebab-case keys) to the camelCase hook params.
 *  Used by both the client table and the server prefetch so both produce an
 *  identical queryKey. */
export function toAdminUsersParams(state: AdminUsersUrlState): AdminUsersParams {
  return {
    page: state.page,
    pageSize: state["page-size"],
    search: state.search,
    role: state.role,
    status: state.status,
    sortBy: state["sort-by"],
    sortDir: state["sort-dir"],
  };
}
