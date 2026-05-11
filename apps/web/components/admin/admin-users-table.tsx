"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { useQueryStates, parseAsString, parseAsInteger } from "nuqs";

import { MoreHorizontal, X } from "lucide-react";
import { toast } from "@/components/ui/sonner";
import type { ColumnDef, SortingState } from "@tanstack/react-table";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable } from "@/components/data-table/data-table";
import { SearchInput } from "@/components/data-table/search-input";
import { columns as baseColumns } from "@/app/(app)/admin/users/columns";
import {
  useAdminUsers,
  useDeactivateUser,
  useReactivateUser,
  type AdminUser,
} from "@/lib/hooks/use-admin-users";
import { EditUserDialog } from "@/components/admin/edit-user-dialog";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* ------------------------------------------------------------------ */
/*  Sort column ID to RPC field mapping                                */
/* ------------------------------------------------------------------ */

const SORT_COLUMN_MAP: Record<string, string> = {
  user: "first_name",
  role: "app_role",
  status: "is_active",
  joined: "created_at",
};

/* ------------------------------------------------------------------ */
/*  Dialog state                                                       */
/* ------------------------------------------------------------------ */

type DialogAction =
  | { type: "deactivate"; user: AdminUser }
  | { type: "reactivate"; user: AdminUser };

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function AdminUsersTable({ currentUserId }: { currentUserId: string }) {
  const [filters, setFilters] = useQueryStates(
    {
      search: parseAsString.withDefault(""),
      role: parseAsString,
      status: parseAsString,
      page: parseAsInteger.withDefault(1),
      "page-size": parseAsInteger.withDefault(10),
      "sort-by": parseAsString.withDefault("created_at"),
      "sort-dir": parseAsString.withDefault("desc"),
    },
    { history: "replace" },
  );
  const [dialog, setDialog] = useState<DialogAction | null>(null);
  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [resetPwdTarget, setResetPwdTarget] = useState<AdminUser | null>(null);

  // Portal cleanup: close overlay on unmount to prevent removeChild crash.
  useEffect(() => {
    return () => {
      setDialog(null);
      setEditTarget(null);
      setResetPwdTarget(null);
    };
  }, []);

  const { data, isLoading, isError, refetch } = useAdminUsers({
    page: filters.page,
    pageSize: filters["page-size"],
    search: filters.search,
    role: filters.role,
    status: filters.status,
    sortBy: filters["sort-by"],
    sortDir: filters["sort-dir"],
  });

  const hasActiveFilters = !!(filters.search || filters.role || filters.status);
  const deactivate = useDeactivateUser();
  const reactivate = useReactivateUser();

  const isPending = deactivate.isPending || reactivate.isPending;

  const handleConfirm = useCallback(() => {
    if (!dialog || isPending) return;

    switch (dialog.type) {
      case "deactivate":
        deactivate.mutate(dialog.user.id, {
          onSuccess: (data) => {
            toast.success(
              data?.status === "no_change" ? "User was already deactivated" : "User deactivated",
            );
            setDialog(null);
          },
          onError: () => toast.error("Something went wrong. Please try again."),
        });
        break;
      case "reactivate":
        reactivate.mutate(dialog.user.id, {
          onSuccess: (data) => {
            toast.success(
              data?.status === "no_change" ? "User was already active" : "User reactivated",
            );
            setDialog(null);
          },
          onError: () => toast.error("Something went wrong. Please try again."),
        });
        break;
    }
  }, [dialog, isPending, deactivate, reactivate]);

  /* Build columns with action cell (memoized to avoid column model rebuild on every render) */
  const columnsWithActions = useMemo<ColumnDef<AdminUser>[]>(
    () =>
      baseColumns.map((col) => {
        if (col.id !== "actions") return col;
        return {
          ...col,
          cell: ({ row }) => {
            const user = row.original;
            // Privilege guard mirrors the server-side check: an admin cannot
            // reset another admin's password. Defense in depth; the Server
            // Action is still the SSoT.
            const isOtherAdmin =
              user.appRole === "admin" && user.id !== currentUserId;
            const hasEmail = !!user.email;
            const resetDisabled = !hasEmail || isOtherAdmin;
            const resetDisabledReason = !hasEmail
              ? "User has no email"
              : isOtherAdmin
                ? "Cannot reset another admin's password"
                : undefined;
            return (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-11" aria-label="Row actions">
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setEditTarget(user)}>
                    Edit user
                  </DropdownMenuItem>
                  {resetDisabled && resetDisabledReason ? (
                    // Radix Tooltip does not fire over a disabled menu item
                    // because the item has pointer-events: none. Wrap the
                    // item in a focusable span so the Tooltip trigger picks
                    // up hover and keyboard focus. aria-disabled mirrors the
                    // disabled state for screen readers.
                    <TooltipProvider delayDuration={150}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span tabIndex={0} className="block">
                            <DropdownMenuItem
                              disabled
                              aria-disabled="true"
                              onSelect={(e) => e.preventDefault()}
                            >
                              Reset password
                            </DropdownMenuItem>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="left">{resetDisabledReason}</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ) : (
                    <DropdownMenuItem onSelect={() => setResetPwdTarget(user)}>
                      Reset password
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  {user.isActive ? (
                    <DropdownMenuItem
                      className="text-destructive"
                      onSelect={() => setDialog({ type: "deactivate", user })}
                    >
                      Deactivate
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onSelect={() => setDialog({ type: "reactivate", user })}>
                      Reactivate
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            );
          },
        };
      }),
    [currentUserId],
  );

  const handlePaginationChange = useCallback(
    (pagination: { pageIndex: number; pageSize: number }) => {
      void setFilters({
        page: pagination.pageIndex + 1,
        "page-size": pagination.pageSize,
      });
    },
    [setFilters],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      void setFilters({ search: value || null, page: null });
    },
    [setFilters],
  );

  /* Sorting: convert TanStack SortingState to URL params */
  const sortingState: SortingState = useMemo(() => {
    const rpcField = filters["sort-by"];
    const colId = Object.entries(SORT_COLUMN_MAP).find(([, v]) => v === rpcField)?.[0];
    if (!colId) return [];
    return [{ id: colId, desc: filters["sort-dir"] === "desc" }];
  }, [filters]);

  const handleSortingChange = useCallback(
    (next: SortingState) => {
      if (next.length === 0) {
        void setFilters({ "sort-by": null, "sort-dir": null, page: null });
      } else {
        const { id, desc } = next[0];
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

  const handleClearAllFilters = useCallback(() => {
    void setFilters({
      search: null,
      role: null,
      status: null,
      page: null,
    });
  }, [setFilters]);

  /* Dialog description text */
  const dialogTitle = dialog
    ? dialog.type === "deactivate"
      ? "Deactivate user"
      : "Reactivate user"
    : "";

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12">
        <p className="text-muted-foreground text-sm">Failed to load users. Please try again.</p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="border-border-divider border-b pb-6">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-start">
          <SearchInput
            onChange={handleSearchChange}
            placeholder="Search by name, email, or ID..."
            aria-label="Search users"
          />

          <div className="grid w-full min-w-0 grid-cols-2 gap-2 lg:flex lg:w-auto lg:flex-nowrap lg:gap-3">
            <Select
              value={filters.role ?? "all"}
              onValueChange={(v) => void setFilters({ role: v === "all" ? null : v, page: 1 })}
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
              onValueChange={(v) => void setFilters({ status: v === "all" ? null : v, page: 1 })}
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

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={handleClearAllFilters}>
              <X className="mr-1 size-4" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {/* ARIA live region for no-results announcement */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {!isLoading && data && data.users.length === 0 && hasActiveFilters
          ? "No users match your search."
          : ""}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <DataTable
          columns={columnsWithActions}
          data={data?.users ?? []}
          isLoading={isLoading}
          emptyMessage={{
            filtered: "No users match your search or filters.",
            empty: "No users yet.",
          }}
          hasActiveFilters={hasActiveFilters}
          pageCount={data?.totalPages ?? 0}
          totalCount={data?.total}
          onPaginationChange={handlePaginationChange}
          sorting={sortingState}
          onSortingChange={handleSortingChange}
          paginationSeed={{
            pageIndex: filters.page - 1,
            pageSize: filters["page-size"],
          }}
        />
      </div>

      {/* Deactivate / Reactivate confirmation dialog */}
      <AlertDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dialogTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {dialog ? (
                dialog.type === "deactivate" ? (
                  <>
                    Deactivate <span className="text-foreground font-medium">{dialog.user.email}</span>? This user will lose access immediately.
                  </>
                ) : (
                  <>
                    Reactivate <span className="text-foreground font-medium">{dialog.user.email}</span>? This user will regain access.
                  </>
                )
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={dialog?.type === "deactivate" ? "destructive" : "default"}
              onClick={handleConfirm}
              disabled={isPending}
            >
              {isPending
                ? "Processing..."
                : dialog?.type === "deactivate"
                  ? "Deactivate"
                  : "Reactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit user dialog */}
      <EditUserDialog user={editTarget} onClose={() => setEditTarget(null)} />

      {/* Reset password dialog */}
      {resetPwdTarget && (
        <ResetPasswordDialog
          user={resetPwdTarget}
          onClose={() => setResetPwdTarget(null)}
        />
      )}
    </>
  );
}
