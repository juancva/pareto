"use client";

import { CalendarIcon, X } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import type { AuditLogFilterState } from "@/components/admin/audit-log/use-audit-log-filters";
import { OptionFilter } from "@/components/data-table/option-filter";
import { SearchInput } from "@/components/data-table/search-input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { AUDIT_ACTION_OPTIONS, ENTITY_TYPE_OPTIONS } from "@/lib/audit/types";
import { useViewerTimeZone } from "@/lib/hooks/use-viewer-time-zone";
import { cn, formatDate } from "@repo/utils";

export function AuditLogFilters({ filterState }: { filterState: AuditLogFilterState }) {
  const { filters } = filterState;

  return (
    <div className="@container">
      <div className="grid grid-cols-2 items-start gap-2 @3xl:flex @3xl:flex-wrap">
        <SearchInput
          placeholder="Search by user, action, or ID..."
          aria-label="Search audit logs"
          key={filterState.searchBoxKey}
          onChange={filterState.changeSearch}
          className="col-span-2 @3xl:w-40 @3xl:max-w-sm @3xl:grow"
        />
        <OptionFilter
          label="Filter by action"
          allLabel="All actions"
          value={filters.action}
          options={AUDIT_ACTION_OPTIONS}
          onChange={filterState.changeAction}
          className="@3xl:w-44"
        />
        <OptionFilter
          label="Filter by entity type"
          allLabel="All entities"
          value={filters["entity-type"]}
          options={ENTITY_TYPE_OPTIONS}
          onChange={filterState.changeEntityType}
          className="@3xl:w-36"
        />
        <DateRangeFilter range={filterState.dateRange} onChange={filterState.changeDateRange} />

        {filterState.hasActiveFilters && (
          <Button variant="ghost" className="col-span-2" onClick={filterState.clearFilters}>
            <X />
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}

interface DateRangeFilterProps {
  range: DateRange | undefined;
  onChange: (range: DateRange | undefined) => void;
}

function DateRangeFilter({ range, onChange }: DateRangeFilterProps) {
  const chosen = dateRangeText(range, useViewerTimeZone());
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label={chosen ? `Filter by date range: ${chosen}` : "Filter by date range"}
          className={cn(
            "col-span-2 w-full justify-start text-left font-normal @3xl:w-60",
            !chosen && "text-muted-foreground",
          )}
        >
          <CalendarIcon className="mr-2 size-4" />
          {chosen ?? "Pick a date range"}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="range" selected={range} onSelect={onChange} numberOfMonths={2} autoFocus />
      </PopoverContent>
    </Popover>
  );
}

function dateRangeText(range: DateRange | undefined, timeZone: string): string | null {
  const from = range?.from && formatDate(range.from, timeZone);
  const to = range?.to && formatDate(range.to, timeZone);
  if (from && to) return `${from} - ${to}`;
  return from ?? (to ? `Until ${to}` : null);
}
