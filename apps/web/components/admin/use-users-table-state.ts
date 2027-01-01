"use client";

import { useCallback, useMemo } from "react";
import { useQueryStates } from "nuqs";
import type { PaginationState, SortingState } from "@tanstack/react-table";
import {
  adminUsersSearchParams,
  SORT_FIELD_OF_COLUMN,
  toAdminUsersParams,
} from "@/app/(app)/admin/users/search-params";
import { REPLACE_ENTRY, type UrlEntryOptions } from "@/lib/data-table/replace-entry";
import { useSearchText } from "@/lib/hooks/use-search-text";

const isSortColumn = (id: string): id is keyof typeof SORT_FIELD_OF_COLUMN =>
  Object.hasOwn(SORT_FIELD_OF_COLUMN, id);

export function useUsersTableState() {
  const [filters, setFilters] = useQueryStates(adminUsersSearchParams);
  const { search, searchBoxKey, changeSearch, showSearch, clearSearch } = useSearchText();

  const handlePaginationChange = useCallback(
    (pagination: PaginationState, options?: UrlEntryOptions) => {
      void setFilters(
        { page: pagination.pageIndex + 1, "page-size": pagination.pageSize },
        options,
      );
    },
    [setFilters],
  );

  const sorting: SortingState = useMemo(() => {
    const column = Object.entries(SORT_FIELD_OF_COLUMN).find(
      ([, field]) => field === filters["sort-by"],
    );
    return column ? [{ id: column[0], desc: filters["sort-dir"] === "desc" }] : [];
  }, [filters]);

  const handleSortingChange = useCallback(
    (next: SortingState) => {
      const [column] = next;
      if (!column || !isSortColumn(column.id)) return;
      void setFilters({
        "sort-by": SORT_FIELD_OF_COLUMN[column.id],
        "sort-dir": column.desc ? "desc" : "asc",
        page: null,
      });
    },
    [setFilters],
  );

  const hasChoices = Boolean(filters.role || filters.status);
  const clearChoices = () =>
    void setFilters(
      { role: null, status: null, page: null },
      hasChoices ? undefined : REPLACE_ENTRY,
    );

  return {
    filters,
    search,
    params: toAdminUsersParams(filters, search),
    hasActiveFilters: search !== "" || hasChoices,
    searchBoxKey,
    changeSearch: (text: string) => {
      changeSearch(text);
      void setFilters({ page: null }, REPLACE_ENTRY);
    },
    changeFilters: (next: Partial<Pick<typeof filters, "role" | "status">>) =>
      void setFilters({ ...next, page: null }),
    clearFilters: () => {
      clearSearch();
      clearChoices();
    },
    showOnly: (text: string) => {
      showSearch(text);
      clearChoices();
    },
    sorting,
    handlePaginationChange,
    handleSortingChange,
  };
}

export type UsersTableState = ReturnType<typeof useUsersTableState>;
