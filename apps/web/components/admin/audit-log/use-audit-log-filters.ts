import type { DateRange } from "react-day-picker";
import { useQueryStates } from "nuqs";

import {
  adminAuditLogsSearchParams,
  toAdminAuditLogsParams,
} from "@/app/(app)/admin/audit-logs/search-params";
import { REPLACE_ENTRY, type UrlEntryOptions } from "@/lib/data-table/replace-entry";
import { useSearchText } from "@/lib/hooks/use-search-text";

const NO_FILTERS = {
  page: null,
  action: null,
  "entity-type": null,
  "date-from": null,
  "date-to": null,
};

function midnightAfter(day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
}

function toDateRange(from: Date | null, endsBefore: Date | null): DateRange | undefined {
  if (!from && !endsBefore) return undefined;
  return {
    from: from ?? undefined,
    to: endsBefore ? new Date(endsBefore.getTime() - 1) : undefined,
  };
}

export function useAuditLogFilters() {
  const [filters, setFilters] = useQueryStates(adminAuditLogsSearchParams);
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const { page, "page-size": _pageSize, ...narrowingFilters } = filters;

  const hasChoices = Object.values(narrowingFilters).some(Boolean);

  return {
    filters,
    page,
    changePage: (wanted: number, options?: UrlEntryOptions) =>
      void setFilters({ page: wanted }, options),
    params: toAdminAuditLogsParams(filters, search || null),
    searchBoxKey,
    dateRange: toDateRange(filters["date-from"], filters["date-to"]),
    hasActiveFilters: search !== "" || hasChoices,
    changeSearch: (text: string) => {
      changeSearch(text);
      void setFilters({ page: null }, REPLACE_ENTRY);
    },
    changeAction: (action: typeof filters.action) => void setFilters({ action, page: null }),
    changeEntityType: (entityType: (typeof filters)["entity-type"]) =>
      void setFilters({ "entity-type": entityType, page: null }),
    changeDateRange: (range: DateRange | undefined) =>
      void setFilters({
        page: null,
        "date-from": range?.from ?? null,
        "date-to": range?.to ? midnightAfter(range.to) : null,
      }),
    changePageSize: (pageSize: number) => void setFilters({ "page-size": pageSize, page: null }),
    clearFilters: () => {
      clearSearch();
      void setFilters(NO_FILTERS, hasChoices ? undefined : REPLACE_ENTRY);
    },
  };
}

export type AuditLogFilterState = ReturnType<typeof useAuditLogFilters>;
