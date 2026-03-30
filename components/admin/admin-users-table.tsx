"use client";

import { useState, useCallback } from "react";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";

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
import { columns as baseColumns } from "@/app/(app)/admin/users/columns";
import {
  useAdminUsers,
  useUpdateUserRole,
  useDeactivateUser,
  useReactivateUser,
  type AdminUser,
} from "@/lib/hooks/use-admin-users";

/* ------------------------------------------------------------------ */
/*  Dialog state                                                       */
/* ------------------------------------------------------------------ */

type DialogAction =
  | { type: "changeRole"; user: AdminUser; newRole: "admin" | "standard" }
  | { type: "deactivate"; user: AdminUser }
  | { type: "reactivate"; user: AdminUser };

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function AdminUsersTable() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogAction | null>(null);

  const { data, isLoading } = useAdminUsers({
    page,
    pageSize,
    search,
    role: roleFilter,
    status: statusFilter,
  });
  const updateRole = useUpdateUserRole();
  const deactivate = useDeactivateUser();
  const reactivate = useReactivateUser();

  const isPending = updateRole.isPending || deactivate.isPending || reactivate.isPending;

  const handleConfirm = useCallback(() => {
    if (!dialog || isPending) return;

    switch (dialog.type) {
      case "changeRole":
        updateRole.mutate(
          { userId: dialog.user.id, newRole: dialog.newRole },
          {
            onSuccess: () => {
              toast.success(`Role updated to ${dialog.newRole}`);
              setDialog(null);
            },
            onError: (err) => toast.error(err.message),
          },
        );
        break;
      case "deactivate":
        deactivate.mutate(dialog.user.id, {
          onSuccess: () => {
            toast.success("User deactivated");
            setDialog(null);
          },
          onError: (err) => toast.error(err.message),
        });
        break;
      case "reactivate":
        reactivate.mutate(dialog.user.id, {
          onSuccess: () => {
            toast.success("User reactivated");
            setDialog(null);
          },
          onError: (err) => toast.error(err.message),
        });
        break;
    }
  }, [dialog, isPending, updateRole, deactivate, reactivate]);

  /* Build columns with action cell */
  const columnsWithActions: ColumnDef<AdminUser>[] = baseColumns.map((col) => {
    if (col.id !== "actions") return col;
    return {
      ...col,
      cell: ({ row }) => {
        const user = row.original;
        const targetRole = user.appRole === "admin" ? "standard" : "admin";
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-8" aria-label="Row actions">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => setDialog({ type: "changeRole", user, newRole: targetRole })}
              >
                Change role to {targetRole}
              </DropdownMenuItem>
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
  });

  const handlePaginationChange = useCallback(
    (pagination: { pageIndex: number; pageSize: number }) => {
      setPage(pagination.pageIndex + 1);
      setPageSize(pagination.pageSize);
    },
    [],
  );

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    setPage(1);
  }, []);

  /* Dialog description text */
  const dialogTitle = dialog
    ? dialog.type === "changeRole"
      ? "Change User Role"
      : dialog.type === "deactivate"
        ? "Deactivate User"
        : "Reactivate User"
    : "";

  const dialogDescription = dialog
    ? dialog.type === "changeRole"
      ? `Change ${dialog.user.email} role to "${dialog.newRole}"?`
      : dialog.type === "deactivate"
        ? `Deactivate ${dialog.user.email}? They will lose access immediately.`
        : `Reactivate ${dialog.user.email}? They will regain access.`
    : "";

  return (
    <>
      {/* Filters row */}
      <div className="flex items-center gap-3 pb-4">
        <Select
          value={roleFilter ?? "all"}
          onValueChange={(v) => {
            setRoleFilter(v === "all" ? null : v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-36" aria-label="Filter by role">
            <SelectValue placeholder="All roles" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All roles</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="standard">Standard</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={statusFilter ?? "all"}
          onValueChange={(v) => {
            setStatusFilter(v === "all" ? null : v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-40" aria-label="Filter by status">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="deactivated">Deactivated</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columnsWithActions}
        data={data?.users ?? []}
        isLoading={isLoading}
        emptyMessage="No users found."
        enableGlobalFilter
        onGlobalFilterChange={handleSearchChange}
        pageCount={data?.pages ?? 0}
        onPaginationChange={handlePaginationChange}
      />

      {/* Confirmation dialog */}
      <AlertDialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{dialogTitle}</AlertDialogTitle>
            <AlertDialogDescription>{dialogDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirm} disabled={isPending}>
              {isPending ? "Processing..." : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
