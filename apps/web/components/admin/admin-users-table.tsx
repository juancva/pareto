"use client";

import { useMemo, useState } from "react";

import type { ColumnDef } from "@tanstack/react-table";

import { DataTable } from "@/components/data-table/data-table";
import { columns as baseColumns } from "@/app/(app)/admin/users/columns";
import { useAdminUsers, type AdminUser } from "@repo/hooks";
import { LoadedContent } from "@/components/loaded-content";
import { EditUserDialog } from "@/components/admin/edit-user-dialog";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";
import { UserRowActions, type UserAction } from "@/components/admin/user-row-actions";
import { UserStatusDialog } from "@/components/admin/user-status-dialog";
import { UsersFilters } from "@/components/admin/users-filters";
import { useUsersTableState } from "@/components/admin/use-users-table-state";

type DialogTarget = { action: UserAction; user: AdminUser };

export function AdminUsersTable({ currentUserId }: { currentUserId: string }) {
  const table = useUsersTableState();
  const { filters, hasActiveFilters } = table;
  const [target, setTarget] = useState<DialogTarget | null>(null);

  const query = useAdminUsers(table.params);
  const { data, isLoading, isPlaceholderData } = query;

  const columns = useMemo<ColumnDef<AdminUser>[]>(
    () =>
      baseColumns.map((col) => {
        if (col.id !== "actions") return col;
        return {
          ...col,
          cell: ({ row }) => (
            <UserRowActions
              user={row.original}
              currentUserId={currentUserId}
              onAction={(action, user) => setTarget({ action, user })}
            />
          ),
        };
      }),
    [currentUserId],
  );

  return (
    <>
      <UsersFilters table={table} />

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {data?.users.length === 0 && !isPlaceholderData && hasActiveFilters
          ? "No users match your search."
          : ""}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <LoadedContent name="the users" query={query}>
          <DataTable
            columns={columns}
            data={data?.users ?? []}
            getRowId={({ id }) => id}
            isLoading={isLoading}
            isShowingPreviousRows={isPlaceholderData}
            emptyMessage={{
              filtered: "No users match your search or filters.",
              empty: "No users yet.",
            }}
            hasActiveFilters={hasActiveFilters}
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

      <UserDialogs
        target={target}
        rows={data?.users}
        currentUserId={currentUserId}
        onClose={() => setTarget(null)}
      />
    </>
  );
}

type UserDialogsProps = {
  target: DialogTarget | null;
  rows: AdminUser[] | undefined;
  currentUserId: string;
  onClose: () => void;
};

function UserDialogs({ target, rows, currentUserId, onClose }: UserDialogsProps) {
  if (!target) return null;
  const latest = rows?.find(({ id }) => id === target.user.id) ?? target.user;
  switch (target.action) {
    case "edit":
      return <EditUserDialog user={latest} currentUserId={currentUserId} onClose={onClose} />;
    case "reset-password":
      return <ResetPasswordDialog user={target.user} onClose={onClose} />;
    case "status":
      return <UserStatusDialog user={latest} onClose={onClose} />;
  }
}
