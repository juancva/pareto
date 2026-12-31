"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { UserRowActions, type UserAction } from "@/components/admin/user-row-actions";
import { PersonCell } from "@/components/person-cell";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import { LocalDateTime, RelativeTime } from "@/components/viewer-time";
import type { AdminUser } from "@repo/hooks";
import { useMinuteClock } from "@/lib/hooks/use-minute-clock";
import {
  APP_ROLE_LABEL,
  getRoleBadgeVariant,
  getStatusBadgeVariant,
  statusLabel,
} from "@/lib/admin/utils";

const ACTIVE_FOR_MS = 2 * 60_000;

function TimestampCell({ iso, activeNow }: { iso: string | null; activeNow?: boolean }) {
  const now = useMinuteClock();
  if (!iso) {
    return <span className="text-muted-foreground/60 text-sm">—</span>;
  }
  const isActiveNow = activeNow && now !== null && now - Date.parse(iso) < ACTIVE_FOR_MS;
  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        className="text-muted-foreground focus-visible:ring-ring relative z-10 inline-flex cursor-default items-center gap-2 rounded-sm text-sm focus-visible:ring-2 focus-visible:outline-none"
      >
        {isActiveNow ? (
          <>
            <span aria-hidden="true" className="bg-success size-2 shrink-0 rounded-full" />
            Active now
          </>
        ) : (
          <RelativeTime iso={iso} />
        )}
      </TooltipTrigger>
      <TooltipContent>
        <p>
          <LocalDateTime iso={iso} />
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

function StatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <Badge variant={getStatusBadgeVariant(isActive)} className="pointer-events-none">
      {statusLabel(isActive)}
    </Badge>
  );
}

const DATA_COLUMNS: ColumnDef<AdminUser>[] = [
  {
    id: "role",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Role" />,
    accessorKey: "appRole",
    cell: ({ row }) => {
      const role = row.original.appRole;
      return (
        <Badge
          variant={getRoleBadgeVariant(role)}
          className="pointer-events-none max-w-full truncate"
        >
          {APP_ROLE_LABEL[role]}
        </Badge>
      );
    },
  },
  {
    id: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    accessorKey: "isActive",
    meta: { hideBelowSm: true },
    cell: ({ row }) => <StatusBadge isActive={row.original.isActive} />,
  },
  {
    id: "last_active",
    header: () => <span className="text-sm font-medium">Last active</span>,
    accessorKey: "lastActiveAt",
    meta: { hideBelowLg: true },
    enableSorting: false,
    cell: ({ row }) => <TimestampCell iso={row.original.lastActiveAt} activeNow />,
  },
  {
    id: "last_login",
    header: () => <span className="text-sm font-medium">Last login</span>,
    accessorKey: "lastSignInAt",
    meta: { hideBelowLg: true },
    enableSorting: false,
    cell: ({ row }) => <TimestampCell iso={row.original.lastSignInAt} />,
  },
  {
    id: "joined",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Joined" />,
    accessorKey: "createdAt",
    meta: { hideBelowLg: true },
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
        <PersonCell
          person={original}
          onOpen={() => onAction("edit", original)}
          badgeBelowSm={!original.isActive && <StatusBadge isActive={false} />}
        />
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
