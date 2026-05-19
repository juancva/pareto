"use client";

import { CalendarIcon, X } from "lucide-react";
import { format } from "date-fns";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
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
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { cn } from "@pareto/utils";

/* ------------------------------------------------------------------ */
/*  Known filter options — derived from AUDIT_ACTIONS / ENTITY_TYPES   */
/* ------------------------------------------------------------------ */

const ACTION_OPTIONS = [
  { value: AUDIT_ACTIONS.PROFILE_UPDATED, label: "Profile Updated" },
  { value: AUDIT_ACTIONS.PROFILE_CREATED, label: "Profile Created" },
  { value: AUDIT_ACTIONS.USER_SIGNUP, label: "User Signup" },
  { value: AUDIT_ACTIONS.USER_DEACTIVATED, label: "User Deactivated" },
  { value: AUDIT_ACTIONS.USER_REACTIVATED, label: "User Reactivated" },
  { value: AUDIT_ACTIONS.ROLE_CHANGED, label: "Role Changed" },
  { value: AUDIT_ACTIONS.SETTING_UPDATED, label: "Setting Updated" },
];

const ENTITY_TYPE_OPTIONS = [
  { value: ENTITY_TYPES.USER, label: "User" },
  { value: ENTITY_TYPES.SETTING, label: "Setting" },
  { value: ENTITY_TYPES.ORGANIZATION, label: "Organization" },
];

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

interface AuditLogFiltersProps {
  filters: {
    search: string | null;
    "user-id": string | null;
    action: string | null;
    "entity-type": string | null;
    "date-from": string | null;
    "date-to": string | null;
  };
  hasActiveFilters: boolean;
  dateRange: DateRange | undefined;
  onSearchChange: (value: string) => void;
  onActionChange: (value: string) => void;
  onEntityTypeChange: (value: string) => void;
  onDateRangeChange: (range: DateRange | undefined) => void;
  onClearFilters: () => void;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function AuditLogFilters({
  filters,
  hasActiveFilters,
  dateRange,
  onSearchChange,
  onActionChange,
  onEntityTypeChange,
  onDateRangeChange,
  onClearFilters,
}: AuditLogFiltersProps) {
  return (
    <div className="border-border-divider border-b pb-6">
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start">
        <SearchInput
          placeholder="Search by user, action, or ID..."
          aria-label="Search audit logs"
          defaultValue={filters.search ?? ""}
          onChange={onSearchChange}
          className="lg:flex-1"
        />

        <div className="grid w-full min-w-0 grid-cols-2 gap-2 lg:flex lg:w-auto lg:flex-nowrap lg:gap-3">
          <Select
            value={filters.action ?? "all"}
            onValueChange={onActionChange}
          >
            <SelectTrigger className="w-full min-w-0 lg:w-44" aria-label="Filter by action">
              <SelectValue placeholder="All actions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All actions</SelectItem>
              {ACTION_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters["entity-type"] ?? "all"}
            onValueChange={onEntityTypeChange}
          >
            <SelectTrigger className="w-full min-w-0 lg:w-36" aria-label="Filter by entity type">
              <SelectValue placeholder="All entities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All entities</SelectItem>
              {ENTITY_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn(
                "w-full justify-start text-left font-normal lg:w-60",
                !dateRange && "text-muted-foreground",
              )}
            >
              <CalendarIcon className="mr-2 size-4" />
              {dateRange?.from ? (
                dateRange.to ? (
                  <>
                    {format(dateRange.from, "LLL dd, y")} - {format(dateRange.to, "LLL dd, y")}
                  </>
                ) : (
                  format(dateRange.from, "LLL dd, y")
                )
              ) : (
                "Pick a date range"
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="range"
              selected={dateRange}
              onSelect={onDateRangeChange}
              numberOfMonths={2}
              autoFocus
            />
          </PopoverContent>
        </Popover>

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={onClearFilters}>
            <X className="mr-1 size-4" />
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
