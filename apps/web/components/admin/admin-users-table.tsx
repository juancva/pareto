"use client";

import { useState, useCallback, useMemo } from "react";
import { useQueryStates } from "nuqs";

import type { ColumnDef, SortingState } from "@tanstack/react-table";

import { DataTable } from "@/components/data-table/data-table";
import { columns as baseColumns } from "@/app/(app)/admin/users/columns";
import { useAdminUsers, type AdminUser } from "@repo/hooks";
import { adminUsersSearchParams, toAdminUsersParams } from "@/app/(app)/admin/users/search-params";
import { LoadedContent } from "@/components/loaded-content";
import { EditUserDialog } from "@/components/admin/edit-user-dialog";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";
import { UserRowActions, type UserAction } from "@/components/admin/user-row-actions";
import { UserStatusDialog } from "@/components/admin/user-status-dialog";
import { UsersFilters, hasUsersFilters } from "@/components/admin/users-filters";

const SORT_COLUMN_MAP: Record<string, string> = {
  user: "first_name",
  role: "app_role",
  status: "is_active",
  joined: "created_at",
};

function useUsersTableState() {
  const [filters, setFilters] = useQueryStates(adminUsersSearchParams, { history: "replace" });

  const handlePaginationChange = useCallback(
    (pagination: { pageIndex: number; pageSize: number }) => {
      void setFilters({
        page: pagination.pageIndex + 1,
        "page-size": pagination.pageSize,
      });
    },
    [setFilters],
  );

  const sorting: SortingState = useMemo(() => {
    const rpcField = filters["sort-by"];
    const colId = Object.entries(SORT_COLUMN_MAP).find(([, v]) => v === rpcField)?.[0];
    if (!colId) return [];
    return [{ id: colId, desc: filters["sort-dir"] === "desc" }];
  }, [filters]);

  const handleSortingChange = useCallback(
    (next: SortingState) => {
      const [column] = next;
      if (!column) {
        void setFilters({ "sort-by": null, "sort-dir": null, page: null });
      } else {
        const { id, desc } = column;
        const rpcField = SORT_COLUMN_MAP[id] ?? "created_at";
        void setFilters({
          "sort-by": rpcField,
          "sort-dir": desc ? "desc" : "asc",
          page: null,
        });
      }
    },
    [setFilters],
  );

  return { filters, setFilters, sorting, handlePaginationChange, handleSortingChange };
}

type DialogTarget = { action: UserAction; user: AdminUser };

export function AdminUsersTable({ currentUserId }: { currentUserId: string }) {
  const table = useUsersTableState();
  const { filters } = table;
  const [target, setTarget] = useState<DialogTarget | null>(null);

  const query = useAdminUsers(toAdminUsersParams(filters));
  const { data, isLoading, isPlaceholderData } = query;
  const hasActiveFilters = hasUsersFilters(filters);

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
      <UsersFilters
        filters={filters}
        onChange={(next) => void table.setFilters({ ...next, page: null })}
      />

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
  const latest = rows?.find(({ id }) => id === target?.user.id) ?? target?.user ?? null;
  return (
    <>
      <EditUserDialog
        user={target?.action === "edit" ? latest : null}
        currentUserId={currentUserId}
        onClose={onClose}
      />
      {target?.action === "reset-password" && (
        <ResetPasswordDialog user={target.user} onClose={onClose} />
      )}
      {target?.action === "status" && <UserStatusDialog user={target.user} onClose={onClose} />}
    </>
  );
}
