"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import type { AdminUser } from "@/lib/hooks/use-admin-users";
import { getRoleBadgeVariant, getStatusBadgeVariant } from "@/lib/admin/utils";
import { getInitials } from "@pareto/utils";
import { getPublicAvatarUrl } from "@/lib/storage/avatars";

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
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

// Active-now window: 2 minutes. Matches the client-side heartbeat (60s while
// tab visible) + SQL throttle (1 min), with a grace buffer to avoid flicker
// when a heartbeat is delayed by tab visibility changes or network jitter.
function isActiveNow(iso: string): boolean {
  return Date.now() - new Date(iso).getTime() < 2 * 60_000;
}

function renderTimestampCell(iso: string | null, options?: { activeNow?: boolean }) {
  if (!iso) {
    return <span className="text-muted-foreground/60 text-sm">—</span>;
  }
  const showDot = options?.activeNow && isActiveNow(iso);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="text-muted-foreground inline-flex cursor-default items-center gap-2 text-sm">
          {showDot && (
            <span
              aria-label="Active now"
              className="bg-success size-2 shrink-0 rounded-full"
            />
          )}
          {formatRelativeTime(iso)}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        <p>{DATE_FORMATTER.format(new Date(iso))}</p>
        {showDot && <p className="text-xs">Active in the last 5 minutes</p>}
      </TooltipContent>
    </Tooltip>
  );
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
            {user.avatarUrl && (
              <AvatarImage src={getPublicAvatarUrl(user.avatarUrl)} alt={fullName} />
            )}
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
    id: "last_active",
    header: () => <span className="text-sm font-medium">Last active</span>,
    accessorKey: "lastActiveAt",
    meta: { hideBelowLg: true },
    enableSorting: false,
    cell: ({ row }) => renderTimestampCell(row.original.lastActiveAt, { activeNow: true }),
  },
  {
    id: "last_login",
    header: () => <span className="text-sm font-medium">Last login</span>,
    accessorKey: "lastSignInAt",
    meta: { hideBelowLg: true },
    enableSorting: false,
    cell: ({ row }) => renderTimestampCell(row.original.lastSignInAt),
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
