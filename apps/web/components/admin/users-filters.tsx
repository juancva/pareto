"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchInput } from "@/components/data-table/search-input";

type Values = { search: string | null; role: string | null; status: string | null };

type Props = {
  filters: Values;
  onChange: (next: Partial<Values>) => void;
};

export function hasUsersFilters({ search, role, status }: Values): boolean {
  return !!(search || role || status);
}

export function UsersFilters({ filters, onChange }: Props) {
  return (
    <div className="border-border-divider border-b pb-6">
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start">
        <SearchInput
          defaultValue={filters.search ?? ""}
          onChange={(value) => onChange({ search: value || null })}
          placeholder="Search by name, email, or ID..."
          aria-label="Search users"
        />

        <div className="grid w-full min-w-0 grid-cols-2 gap-2 lg:flex lg:w-auto lg:flex-nowrap lg:gap-3">
          <Select
            value={filters.role ?? "all"}
            onValueChange={(v) => onChange({ role: v === "all" ? null : v })}
          >
            <SelectTrigger className="w-full min-w-0 lg:w-36" aria-label="Filter by role">
              <SelectValue placeholder="All roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="standard">Standard</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={filters.status ?? "all"}
            onValueChange={(v) => onChange({ status: v === "all" ? null : v })}
          >
            <SelectTrigger className="w-full min-w-0 lg:w-40" aria-label="Filter by status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="deactivated">Deactivated</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {hasUsersFilters(filters) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange({ search: null, role: null, status: null })}
          >
            <X className="mr-1 size-4" />
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
