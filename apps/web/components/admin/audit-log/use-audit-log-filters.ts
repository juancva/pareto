import type { DateRange } from "react-day-picker";
import { useQueryStates } from "nuqs";

import { adminAuditLogsSearchParams } from "@/app/(app)/admin/audit-logs/search-params";

const NO_FILTERS = {
  search: null,
  "user-id": null,
  action: null,
  "entity-type": null,
  "date-from": null,
  "date-to": null,
};

function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

function toDateRange(from: string | null, to: string | null): DateRange | undefined {
  if (!from && !to) return undefined;
  return { from: from ? new Date(from) : undefined, to: to ? new Date(to) : undefined };
}

export function useAuditLogFilters() {
  const [filters, setFilters] = useQueryStates(adminAuditLogsSearchParams, { history: "replace" });
  const { "page-size": _pageSize, ...narrowingFilters } = filters;

  return {
    filters,
    dateRange: toDateRange(filters["date-from"], filters["date-to"]),
    hasActiveFilters: Object.values(narrowingFilters).some(Boolean),
    changeSearch: (value: string) => void setFilters({ search: value || null }),
    changeAction: (value: string) => void setFilters({ action: value === "all" ? null : value }),
    changeEntityType: (value: string) =>
      void setFilters({ "entity-type": value === "all" ? null : value }),
    changeDateRange: (range: DateRange | undefined) =>
      void setFilters({
        "date-from": range?.from ? range.from.toISOString() : null,
        "date-to": range?.to ? endOfDay(range.to).toISOString() : null,
      }),
    changePageSize: (pageSize: number) => void setFilters({ "page-size": pageSize }),
    clearFilters: () => void setFilters(NO_FILTERS),
  };
}
