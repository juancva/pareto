import type { DateRange } from "react-day-picker";
import { useQueryStates } from "nuqs";

import {
  adminAuditLogsSearchParams,
  toAdminAuditLogsParams,
} from "@/app/(app)/admin/audit-logs/search-params";
import { useSearchText } from "@/lib/hooks/use-search-text";

const NO_FILTERS = {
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
  const [filters, setFilters] = useQueryStates(adminAuditLogsSearchParams, { history: "replace" });
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const { "page-size": _pageSize, ...narrowingFilters } = filters;

  return {
    filters,
    params: toAdminAuditLogsParams(filters, search || null),
    searchBoxKey,
    dateRange: toDateRange(filters["date-from"], filters["date-to"]),
    hasActiveFilters: search !== "" || Object.values(narrowingFilters).some(Boolean),
    changeSearch,
    changeAction: (value: string) => void setFilters({ action: value === "all" ? null : value }),
    changeEntityType: (value: string) =>
      void setFilters({ "entity-type": value === "all" ? null : value }),
    changeDateRange: (range: DateRange | undefined) =>
      void setFilters({
        "date-from": range?.from ?? null,
        "date-to": range?.to ? midnightAfter(range.to) : null,
      }),
    changePageSize: (pageSize: number) => void setFilters({ "page-size": pageSize }),
    clearFilters: () => {
      clearSearch();
      void setFilters(NO_FILTERS);
    },
  };
}

export type AuditLogFilterState = ReturnType<typeof useAuditLogFilters>;
