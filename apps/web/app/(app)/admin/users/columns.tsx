"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import type { AdminUser } from "@/lib/hooks/use-admin-users";
import { getRoleBadgeVariant, getStatusBadgeVariant } from "@/lib/admin/utils";
import { getInitials } from "@/lib/utils/initials";

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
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
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="text-muted-foreground cursor-default text-sm">
            {formatRelativeTime(row.original.createdAt)}
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <p>{DATE_FORMATTER.format(new Date(row.original.createdAt))}</p>
        </TooltipContent>
      </Tooltip>
    ),
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: () => null, // Rendered by parent component via meta
    enableHiding: false,
  },
];
