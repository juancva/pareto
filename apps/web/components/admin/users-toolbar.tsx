"use client";

import { useState } from "react";
import { Download, UserPlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import type { UsersTableState } from "@/components/admin/use-users-table-state";
import { OptionFilter } from "@/components/data-table/option-filter";
import { SearchInput } from "@/components/data-table/search-input";
import { APP_ROLE_OPTIONS, statusLabel } from "@/lib/admin/utils";
import { useExportUsers } from "@/lib/hooks/use-admin-users";
import { errorText } from "@repo/db/errors";

const STATUS_OPTIONS = [
  { value: "active", label: statusLabel(true) },
  { value: "deactivated", label: statusLabel(false) },
] as const;

interface UsersToolbarProps {
  table: UsersTableState;
  onInvite: () => void;
}

export function UsersToolbar({ table, onInvite }: UsersToolbarProps) {
  const { filters, changeFilters } = table;
  const [isSearchPending, setIsSearchPending] = useState(false);

  return (
    <div className="border-border-divider @container border-b pb-6">
      <div className="grid grid-cols-2 items-start gap-2 @min-[28rem]:flex @min-[28rem]:flex-wrap">
        <SearchInput
          key={table.searchBoxKey}
          initialSearch={table.search}
          onChange={table.changeSearch}
          onPendingChange={setIsSearchPending}
          placeholder="Name, email, or ID..."
          aria-label="Search users"
          className="col-span-2 @min-[44rem]:w-40 @min-[44rem]:max-w-sm @min-[44rem]:grow"
        />
        <OptionFilter
          label="Filter by role"
          allLabel="All roles"
          value={filters.role}
          options={APP_ROLE_OPTIONS}
          onChange={(role) => changeFilters({ role })}
          className="@min-[28rem]:w-auto @min-[28rem]:flex-1 @min-[44rem]:w-36 @min-[44rem]:flex-none"
        />
        <OptionFilter
          label="Filter by status"
          allLabel="All statuses"
          value={filters.status}
          options={STATUS_OPTIONS}
          onChange={(status) => changeFilters({ status })}
          className="@min-[28rem]:w-auto @min-[28rem]:flex-1 @min-[44rem]:w-40 @min-[44rem]:flex-none"
        />

        {table.hasActiveFilters && (
          <Button
            variant="ghost"
            onClick={table.clearFilters}
            className="order-last col-span-2 @max-[58rem]:basis-full @max-[58rem]:justify-start @min-[58rem]:order-none"
          >
            <X />
            Clear filters
          </Button>
        )}

        <ExportButton table={table} isSearchPending={isSearchPending} />
        <Button onClick={onInvite}>
          <UserPlus />
          Invite a user
        </Button>
      </div>
    </div>
  );
}

interface ExportButtonProps {
  table: UsersTableState;
  isSearchPending: boolean;
}

function ExportButton({ table, isSearchPending }: ExportButtonProps) {
  const { mutate, isPending } = useExportUsers();

  return (
    <Button
      variant="outline"
      disabled={isPending || isSearchPending}
      aria-busy={isPending}
      onClick={() =>
        mutate(table.params, {
          onError: (error) => toast.error(errorText(error), { id: "users.export" }),
        })
      }
      className="@min-[28rem]:@max-[58rem]:min-w-11 @min-[44rem]:ml-auto"
    >
      <Download />
      <span className="@min-[28rem]:@max-[58rem]:sr-only">Export CSV</span>
    </Button>
  );
}
