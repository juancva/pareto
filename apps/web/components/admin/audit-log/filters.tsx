"use client";

import { CalendarIcon, X } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import type { AuditLogFilterState } from "@/components/admin/audit-log/use-audit-log-filters";
import { SearchInput } from "@/components/data-table/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { AUDIT_ACTION_OPTIONS, ENTITY_TYPE_OPTIONS } from "@/lib/audit/types";
import { useViewerTimeZone } from "@/lib/hooks/use-viewer-time-zone";
import { cn, formatDate } from "@repo/utils";

export function AuditLogFilters({ filterState }: { filterState: AuditLogFilterState }) {
  const { filters } = filterState;

  return (
    <div className="border-border-divider border-b pb-6">
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start">
        <SearchInput
          placeholder="Search by user, action, or ID..."
          aria-label="Search audit logs"
          key={filterState.searchBoxKey}
          onChange={filterState.changeSearch}
          className="lg:flex-1"
        />

        <div className="grid w-full min-w-0 grid-cols-2 gap-2 lg:flex lg:w-auto lg:flex-nowrap lg:gap-3">
          <OptionFilter
            label="Filter by action"
            allLabel="All actions"
            value={filters.action}
            options={AUDIT_ACTION_OPTIONS}
            onChange={filterState.changeAction}
            className="lg:w-44"
          />
          <OptionFilter
            label="Filter by entity type"
            allLabel="All entities"
            value={filters["entity-type"]}
            options={ENTITY_TYPE_OPTIONS}
            onChange={filterState.changeEntityType}
            className="lg:w-36"
          />
        </div>

        <DateRangeFilter range={filterState.dateRange} onChange={filterState.changeDateRange} />

        {filterState.hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={filterState.clearFilters}>
            <X className="mr-1 size-4" />
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}

interface OptionFilterProps {
  label: string;
  allLabel: string;
  value: string | null;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  className: string;
}

function OptionFilter({ label, allLabel, value, options, onChange, className }: OptionFilterProps) {
  return (
    <Select value={value ?? "all"} onValueChange={onChange}>
      <SelectTrigger className={cn("w-full min-w-0", className)} aria-label={label}>
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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
            "w-full justify-start text-left font-normal lg:w-60",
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
