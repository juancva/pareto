"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { UsersTableState } from "@/components/admin/use-users-table-state";
import { OptionFilter } from "@/components/data-table/option-filter";
import { SearchInput } from "@/components/data-table/search-input";
import { APP_ROLE_OPTIONS } from "@/lib/admin/utils";

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "deactivated", label: "Deactivated" },
] as const;

export function UsersFilters({ table }: { table: UsersTableState }) {
  const { filters, changeFilters } = table;

  return (
    <div className="border-border-divider border-b pb-6">
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start">
        <SearchInput
          key={table.searchBoxKey}
          onChange={table.changeSearch}
          placeholder="Search by name, email, or ID..."
          aria-label="Search users"
        />

        <div className="grid w-full min-w-0 grid-cols-2 gap-2 lg:flex lg:w-auto lg:flex-nowrap lg:gap-3">
          <OptionFilter
            label="Filter by role"
            allLabel="All roles"
            value={filters.role}
            options={APP_ROLE_OPTIONS}
            onChange={(role) => changeFilters({ role })}
            className="lg:w-36"
          />
          <OptionFilter
            label="Filter by status"
            allLabel="All statuses"
            value={filters.status}
            options={STATUS_OPTIONS}
            onChange={(status) => changeFilters({ status })}
            className="lg:w-40"
          />
        </div>

        {table.hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={table.clearFilters}>
            <X className="mr-1 size-4" />
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
