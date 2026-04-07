"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import type { AuditLogEntry } from "@/lib/hooks/use-admin-audit-logs";
import { getActionVariant } from "@/lib/admin/utils";
import { getInitials } from "@/lib/utils/initials";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatDateTime(iso: string): string {
  return DATE_TIME_FORMATTER.format(new Date(iso));
}

function getActionLabel(action: string): string {
  const parts = action.split(".");
  return parts.length > 1 ? parts[parts.length - 1] : action;
}

/* ------------------------------------------------------------------ */
/*  Columns                                                            */
/* ------------------------------------------------------------------ */

export const columns: ColumnDef<AuditLogEntry>[] = [
  {
    id: "timestamp",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Timestamp" />,
    accessorKey: "createdAt",
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm whitespace-nowrap">
        {formatDateTime(row.original.createdAt)}
      </span>
    ),
  },
  {
    id: "user",
    header: ({ column }) => <DataTableColumnHeader column={column} title="User" />,
    cell: ({ row }) => {
      const entry = row.original;
      if (!entry.userId) {
        return <span className="text-muted-foreground text-sm italic">System</span>;
      }
      const fullName =
        [entry.userFirstName, entry.userLastName].filter(Boolean).join(" ") || "Unknown";
      return (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-8 shrink-0">
            {entry.userAvatarUrl && <AvatarImage src={entry.userAvatarUrl} alt={fullName} />}
            <AvatarFallback className="text-xs">
              {getInitials(entry.userFirstName, entry.userLastName)}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{fullName}</span>
            {entry.userEmail && (
              <span className="text-muted-foreground truncate text-xs">{entry.userEmail}</span>
            )}
          </div>
        </div>
      );
    },
  },
  {
    id: "action",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Action" />,
    accessorKey: "action",
    cell: ({ row }) => {
      const action = row.original.action;
      const variant = getActionVariant(action);
      return (
        <Badge variant={variant} className="pointer-events-none cursor-default">
          {getActionLabel(action)}
        </Badge>
      );
    },
  },
  {
    id: "entity",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Entity" />,
    cell: ({ row }) => {
      const { entityType, entityId } = row.original;
      if (!entityType) return <span className="text-muted-foreground text-sm">N/A</span>;
      const needsTruncate = entityId && entityId.length > 12;
      const displayId = needsTruncate ? entityId.slice(0, 12) + "..." : entityId;
      const content = (
        <div className="flex min-w-0 flex-col gap-0.5">
          <Badge
            variant="secondary"
            className="pointer-events-none w-fit cursor-default capitalize"
          >
            {entityType}
          </Badge>
          {entityId && <span className="text-muted-foreground font-mono text-xs">{displayId}</span>}
        </div>
      );
      if (!needsTruncate) return content;
      return (
        <Tooltip>
          <TooltipTrigger asChild>{content}</TooltipTrigger>
          <TooltipContent>
            <p className="font-mono text-xs">{entityId}</p>
          </TooltipContent>
        </Tooltip>
      );
    },
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: () => <ChevronRight className="text-muted-foreground size-4" />,
  },
];
