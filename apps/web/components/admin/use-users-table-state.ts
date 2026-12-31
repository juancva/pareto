"use client";

import { useCallback, useMemo } from "react";
import { useQueryStates } from "nuqs";
import type { PaginationState, SortingState } from "@tanstack/react-table";
import {
  adminUsersSearchParams,
  SORT_FIELD_OF_COLUMN,
  toAdminUsersParams,
} from "@/app/(app)/admin/users/search-params";
import { useSearchText } from "@/lib/hooks/use-search-text";

const isSortColumn = (id: string): id is keyof typeof SORT_FIELD_OF_COLUMN =>
  Object.hasOwn(SORT_FIELD_OF_COLUMN, id);

export function useUsersTableState() {
  const [filters, setFilters] = useQueryStates(adminUsersSearchParams, { history: "replace" });
  const { search, searchBoxKey, changeSearch, showSearch, clearSearch } = useSearchText();

  const handlePaginationChange = useCallback(
    (pagination: PaginationState) => {
      void setFilters({
        page: pagination.pageIndex + 1,
        "page-size": pagination.pageSize,
      });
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
      if (!column) {
        void setFilters({ "sort-by": null, "sort-dir": null, page: null });
      } else {
        const { id, desc } = column;
        void setFilters({
          "sort-by": isSortColumn(id) ? SORT_FIELD_OF_COLUMN[id] : null,
          "sort-dir": desc ? "desc" : "asc",
          page: null,
        });
      }
    },
    [setFilters],
  );

  const clearChoices = () => void setFilters({ role: null, status: null, page: null });

  return {
    filters,
    search,
    params: toAdminUsersParams(filters, search),
    hasActiveFilters: Boolean(search || filters.role || filters.status),
    searchBoxKey,
    changeSearch: (text: string) => {
      changeSearch(text);
      void setFilters({ page: null });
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
