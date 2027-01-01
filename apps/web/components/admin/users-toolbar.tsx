"use client";

import { useState } from "react";
import { Download, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import type { UsersTableState } from "@/components/admin/use-users-table-state";
import { InviteButton } from "@/components/admin/invite-button";
import { OptionFilter } from "@/components/data-table/option-filter";
import { SearchInput } from "@/components/data-table/search-input";
import { APP_ROLE_OPTIONS, statusLabel } from "@/lib/admin/utils";
import { USERS_TOOLBAR } from "@/lib/data-table/toolbar-shapes";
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
    <div className="@container">
      <div className={USERS_TOOLBAR.row}>
        <SearchInput
          key={table.searchBoxKey}
          initialSearch={table.search}
          onChange={table.changeSearch}
          onPendingChange={setIsSearchPending}
          placeholder="Name, email, or ID..."
          aria-label="Search users"
          className={USERS_TOOLBAR.slots.search}
        />
        <OptionFilter
          label="Filter by role"
          allLabel="All roles"
          value={filters.role}
          options={APP_ROLE_OPTIONS}
          onChange={(role) => changeFilters({ role })}
          className={USERS_TOOLBAR.slots.role}
        />
        <OptionFilter
          label="Filter by status"
          allLabel="All statuses"
          value={filters.status}
          options={STATUS_OPTIONS}
          onChange={(status) => changeFilters({ status })}
          className={USERS_TOOLBAR.slots.status}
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
        <InviteButton onClick={onInvite} className={USERS_TOOLBAR.slots.invite} />
      </div>
    </div>
  );
}

interface ExportButtonProps {
  table: UsersTableState;
  isSearchPending: boolean;
}

function ExportButton({ table, isSearchPending }: ExportButtonProps) {
  const { mutateAsync, isPending } = useExportUsers();

  return (
    <Button
      variant="outline"
      disabled={isPending || isSearchPending}
      aria-busy={isPending}
      onClick={() =>
        mutateAsync(table.params).catch((error) =>
          toast.error(errorText(error), { id: "users.export" }),
        )
      }
      className={USERS_TOOLBAR.slots.exportCsv}
    >
      <Download />
      <span className="@min-[28rem]:@max-[58rem]:sr-only">Export CSV</span>
    </Button>
  );
}
