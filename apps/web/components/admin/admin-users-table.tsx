"use client";

import { useMemo, useState } from "react";

import { DataTable } from "@/components/data-table/data-table";
import { columnsFor } from "@/app/(app)/admin/users/columns";
import { useAdminUsers, type AdminUser } from "@repo/hooks";
import { LoadedContent } from "@/components/loaded-content";
import { EditUserDialog } from "@/components/admin/edit-user-dialog";
import { InviteUserDialog } from "@/components/admin/invite-user-dialog";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";
import type { UserAction } from "@/components/admin/user-row-actions";
import { UserStatusDialog } from "@/components/admin/user-status-dialog";
import { UsersToolbar } from "@/components/admin/users-toolbar";
import { useUsersTableState } from "@/components/admin/use-users-table-state";

type DialogTarget = { action: UserAction; user: AdminUser } | { action: "invite" };

export function AdminUsersTable({ currentUserId }: { currentUserId: string }) {
  const table = useUsersTableState();
  const { filters, hasActiveFilters } = table;
  const [target, setTarget] = useState<DialogTarget | null>(null);

  const query = useAdminUsers(table.params);
  const { data, isLoading, isPlaceholderData } = query;

  const columns = useMemo(
    () => columnsFor(currentUserId, (action, user) => setTarget({ action, user })),
    [currentUserId],
  );

  return (
    <>
      <UsersToolbar table={table} onInvite={() => setTarget({ action: "invite" })} />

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

      <UserDialogs
        target={target}
        rows={data?.users}
        currentUserId={currentUserId}
        onEditUser={(user) => setTarget({ action: "edit", user })}
        onShowUser={(user) => {
          table.showOnly(user.email);
          setTarget(null);
        }}
        onClose={() => setTarget(null)}
      />
    </>
  );
}

type UserDialogsProps = {
  target: DialogTarget | null;
  rows: AdminUser[] | undefined;
  currentUserId: string;
  onEditUser: (user: AdminUser) => void;
  onShowUser: (user: AdminUser) => void;
  onClose: () => void;
};

function UserDialogs({ target, rows, ...dialog }: UserDialogsProps) {
  if (!target) return null;
  if (target.action === "invite") return <InviteUserDialog {...dialog} />;

  const { currentUserId, onClose } = dialog;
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
