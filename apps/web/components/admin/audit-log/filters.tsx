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
import { AUDIT_LOG_TOOLBAR } from "@/lib/data-table/toolbar-shapes";
import { useViewerTimeZone } from "@/lib/hooks/use-viewer-time-zone";
import { cn, formatDate } from "@repo/utils";

export function AuditLogFilters({ filterState }: { filterState: AuditLogFilterState }) {
  const { filters } = filterState;

  return (
    <div className="@container">
      <div className={AUDIT_LOG_TOOLBAR.row}>
        <SearchInput
          placeholder="Search by user, action, or ID..."
          aria-label="Search the audit log"
          key={filterState.searchBoxKey}
          onChange={filterState.changeSearch}
          className={AUDIT_LOG_TOOLBAR.slots.search}
        />
        <OptionFilter
          label="Filter by action"
          allLabel="All actions"
          value={filters.action}
          options={AUDIT_ACTION_OPTIONS}
          onChange={filterState.changeAction}
          className={AUDIT_LOG_TOOLBAR.slots.action}
        />
        <OptionFilter
          label="Filter by entity type"
          allLabel="All entities"
          value={filters["entity-type"]}
          options={ENTITY_TYPE_OPTIONS}
          onChange={filterState.changeEntityType}
          className={AUDIT_LOG_TOOLBAR.slots.entityType}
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
            "w-full justify-start text-left font-normal",
            AUDIT_LOG_TOOLBAR.slots.dates,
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
