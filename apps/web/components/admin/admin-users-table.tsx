"use client";

import { useMemo } from "react";

import { DataTable } from "@/components/data-table/data-table";
import { columnsFor } from "@/app/(app)/admin/users/columns";
import { useAdminUsers, type AdminUser } from "@repo/hooks";
import { LoadedContent } from "@/components/loaded-content";
import type { UserAction } from "@/components/admin/user-row-actions";
import { UsersToolbar } from "@/components/admin/users-toolbar";
import type { UsersTableState } from "@/components/admin/use-users-table-state";

interface AdminUsersTableProps {
  currentUserId: string;
  table: UsersTableState;
  onInvite: () => void;
  onAction: (action: UserAction, user: AdminUser) => void;
}

export function AdminUsersTable({
  currentUserId,
  table,
  onInvite,
  onAction,
}: AdminUsersTableProps) {
  const { filters, hasActiveFilters } = table;
  const query = useAdminUsers(table.params);
  const { data, isLoading, isPlaceholderData } = query;

  const columns = useMemo(() => columnsFor(currentUserId, onAction), [currentUserId, onAction]);

  return (
    <>
      <UsersToolbar table={table} onInvite={onInvite} />

      <div className="flex min-w-0 flex-col gap-4">
        <LoadedContent name="the users" query={query}>
          <DataTable
            columns={columns}
            data={data?.users ?? []}
            isLoading={isLoading}
            isShowingPreviousRows={isPlaceholderData}
            emptyMessage={{
              filtered: "No users match your search or filters.",
              empty: "No users yet.",
            }}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={table.clearFilters}
            pageCount={data?.totalPages ?? 0}
            totalCount={data?.total}
            onPaginationChange={table.handlePaginationChange}
            sorting={table.sorting}
            onSortingChange={table.handleSortingChange}
            pagination={{
              pageIndex: filters.page - 1,
              pageSize: filters["page-size"],
            }}
          />
        </LoadedContent>
      </div>
    </>
  );
}
