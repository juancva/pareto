import type { DateRange } from "react-day-picker";
import { useQueryStates } from "nuqs";

import {
  adminAuditLogsSearchParams,
  toAdminAuditLogsParams,
} from "@/app/(app)/admin/audit-logs/search-params";
import { REPLACE_ENTRY } from "@/lib/data-table/replace-entry";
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
  const [filters, setFilters] = useQueryStates(adminAuditLogsSearchParams);
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const { "page-size": _pageSize, ...narrowingFilters } = filters;

  const hasChoices = Object.values(narrowingFilters).some(Boolean);

  return {
    filters,
    params: toAdminAuditLogsParams(filters, search || null),
    searchBoxKey,
    dateRange: toDateRange(filters["date-from"], filters["date-to"]),
    hasActiveFilters: search !== "" || hasChoices,
    changeSearch,
    changeAction: (action: typeof filters.action) => void setFilters({ action }),
    changeEntityType: (entityType: (typeof filters)["entity-type"]) =>
      void setFilters({ "entity-type": entityType }),
    changeDateRange: (range: DateRange | undefined) =>
      void setFilters({
        "date-from": range?.from ?? null,
        "date-to": range?.to ? midnightAfter(range.to) : null,
      }),
    changePageSize: (pageSize: number) => void setFilters({ "page-size": pageSize }),
    clearFilters: () => {
      clearSearch();
      void setFilters(NO_FILTERS, hasChoices ? undefined : REPLACE_ENTRY);
    },
  };
}

export type AuditLogFilterState = ReturnType<typeof useAuditLogFilters>;
