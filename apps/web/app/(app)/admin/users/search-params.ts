/**
 * URL state SSoT for the admin users table.
 *
 * The SAME nuqs parser map drives the client (`useQueryStates`) and the server
 * (`createLoader` in page.tsx). Sharing the parsers guarantees the server
 * prefetch derives the exact same filter values the client does, so the
 * React Query queryKey matches and hydration is a no-op (no skeleton flash,
 * no duplicate fetch). NO "use client": this module is imported by both the
 * Server Component page and the client table.
 */
import { parseAsString, parseAsInteger, type inferParserType } from "nuqs/server";
import type { AdminUsersParams } from "@pareto/hooks";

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
