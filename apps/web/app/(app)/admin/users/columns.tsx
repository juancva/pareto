"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { UserRowActions, type UserAction } from "@/components/admin/user-row-actions";
import { ListDetails } from "@/components/data-table/list-details";
import { TimestampCell } from "@/components/data-table/timestamp-cell";
import { PersonCell } from "@/components/person-cell";
import { Badge } from "@/components/ui/badge";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import type { AdminUser } from "@repo/hooks";
import {
  APP_ROLE_LABEL,
  getRoleBadgeVariant,
  getStatusBadgeVariant,
  statusLabel,
} from "@/lib/admin/utils";

function StatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <Badge variant={getStatusBadgeVariant(isActive)} className="pointer-events-none">
      {statusLabel(isActive)}
    </Badge>
  );
}

function RoleBadge({ appRole }: Pick<AdminUser, "appRole">) {
  return (
    <Badge variant={getRoleBadgeVariant(appRole)} className="pointer-events-none">
      {APP_ROLE_LABEL[appRole]}
    </Badge>
  );
}

const DATA_COLUMNS: ColumnDef<AdminUser>[] = [
  {
    id: "role",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Role" />,
    accessorKey: "appRole",
    meta: { showsFrom: "table" },
    cell: ({ row }) => <RoleBadge appRole={row.original.appRole} />,
  },
  {
    id: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    accessorKey: "isActive",
    meta: { showsFrom: "table" },
    cell: ({ row }) => <StatusBadge isActive={row.original.isActive} />,
  },
  {
    id: "last_active",
    header: () => <span className="text-sm font-medium">Last active</span>,
    accessorKey: "lastActiveAt",
    meta: { showsFrom: "wide-table" },
    enableSorting: false,
    cell: ({ row }) => <TimestampCell iso={row.original.lastActiveAt} activeNow />,
  },
  {
    id: "last_login",
    header: () => <span className="text-sm font-medium">Last login</span>,
    accessorKey: "lastSignInAt",
    meta: { showsFrom: "wide-table" },
    enableSorting: false,
    cell: ({ row }) => <TimestampCell iso={row.original.lastSignInAt} />,
  },
  {
    id: "joined",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Joined" />,
    accessorKey: "createdAt",
    meta: { showsFrom: "wide-table" },
    cell: ({ row }) => <TimestampCell iso={row.original.createdAt} />,
  },
];

export function columnsFor(
  currentUserId: string,
  onAction: (action: UserAction, user: AdminUser) => void,
): ColumnDef<AdminUser>[] {
  return [
    {
      id: "user",
      header: ({ column }) => <DataTableColumnHeader column={column} title="User" />,
      accessorFn: (row) => `${row.firstName} ${row.lastName}`,
      cell: ({ row: { original } }) => (
        <PersonCell person={original} onOpen={() => onAction("edit", original)}>
          <ListDetails>
            <RoleBadge appRole={original.appRole} />
            {!original.isActive && <StatusBadge isActive={false} />}
          </ListDetails>
        </PersonCell>
      ),
    },
    ...DATA_COLUMNS,
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <UserRowActions user={row.original} currentUserId={currentUserId} onAction={onAction} />
      ),
    },
  ];
}
