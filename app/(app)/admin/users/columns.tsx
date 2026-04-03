"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import type { AdminUser } from "@/lib/hooks/use-admin-users";
import { getRoleBadgeVariant, getStatusBadgeVariant } from "@/lib/admin/utils";
import { getInitials } from "@/lib/utils/initials";

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatDate(iso: string): string {
  return DATE_FORMATTER.format(new Date(iso));
}

export const columns: ColumnDef<AdminUser>[] = [
  {
    id: "user",
    header: ({ column }) => <DataTableColumnHeader column={column} title="User" />,
    accessorFn: (row) => `${row.firstName} ${row.lastName}`,
    cell: ({ row }) => {
      const user = row.original;
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ") || "Unnamed";
      return (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-8 shrink-0">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt={fullName} />}
            <AvatarFallback className="text-xs">
              {getInitials(user.firstName, user.lastName)}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{fullName}</span>
            <span className="text-muted-foreground truncate text-xs">{user.email}</span>
          </div>
        </div>
      );
    },
  },
  {
    id: "role",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Role" />,
    accessorKey: "appRole",
    cell: ({ row }) => {
      const role = row.original.appRole;
      return (
        <Badge
          variant={getRoleBadgeVariant(role)}
          className="pointer-events-none max-w-full cursor-default truncate capitalize"
        >
          {role}
        </Badge>
      );
    },
  },
  {
    id: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    accessorKey: "isActive",
    meta: { hideBelowSm: true },
    cell: ({ row }) => {
      const active = row.original.isActive;
      return (
        <Badge
          variant={getStatusBadgeVariant(active)}
          className="pointer-events-none cursor-default"
        >
          {active ? "Active" : "Deactivated"}
        </Badge>
      );
    },
  },
  {
    id: "joined",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Joined" />,
    accessorKey: "createdAt",
    meta: { hideBelowLg: true },
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm">{formatDate(row.original.createdAt)}</span>
    ),
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: () => null, // Rendered by parent component via meta
    enableHiding: false,
  },
];
