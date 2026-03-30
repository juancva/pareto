"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { AuditLogEntry } from "@/lib/hooks/use-admin-audit-logs";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function getInitials(firstName: string | null, lastName: string | null): string {
  const f = firstName?.charAt(0) ?? "";
  const l = lastName?.charAt(0) ?? "";
  return (f + l).toUpperCase() || "?";
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

function getActionVariant(action: string): "default" | "secondary" | "destructive" | "outline" {
  if (action.endsWith(".created") || action.endsWith(".signup")) return "default";
  if (action.endsWith(".updated") || action.endsWith(".changed")) return "outline";
  if (action.endsWith(".deleted") || action.endsWith(".deactivated")) return "destructive";
  return "secondary";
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
    header: "Timestamp",
    accessorKey: "createdAt",
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm whitespace-nowrap">
        {formatDateTime(row.original.createdAt)}
      </span>
    ),
  },
  {
    id: "user",
    header: "User",
    cell: ({ row }) => {
      const entry = row.original;
      if (!entry.userId) {
        return <span className="text-muted-foreground text-sm italic">System</span>;
      }
      const fullName =
        [entry.userFirstName, entry.userLastName].filter(Boolean).join(" ") || "Unknown";
      return (
        <div className="flex items-center gap-3">
          <Avatar className="size-7">
            {entry.userAvatarUrl && <AvatarImage src={entry.userAvatarUrl} alt={fullName} />}
            <AvatarFallback className="text-xs">
              {getInitials(entry.userFirstName, entry.userLastName)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-medium">{fullName}</span>
            {entry.userEmail && (
              <span className="text-muted-foreground text-xs">{entry.userEmail}</span>
            )}
          </div>
        </div>
      );
    },
  },
  {
    id: "action",
    header: "Action",
    accessorKey: "action",
    cell: ({ row }) => {
      const action = row.original.action;
      const variant = getActionVariant(action);
      return (
        <Badge variant={variant} className={variant === "outline" ? "text-warning" : undefined}>
          {getActionLabel(action)}
        </Badge>
      );
    },
  },
  {
    id: "entity",
    header: "Entity",
    cell: ({ row }) => {
      const { entityType, entityId } = row.original;
      if (!entityType) return <span className="text-muted-foreground text-sm">N/A</span>;
      return (
        <span className="text-sm">
          {entityType}
          {entityId && (
            <span className="text-muted-foreground ml-1">
              {entityId.length > 8 ? entityId.slice(0, 8) + "..." : entityId}
            </span>
          )}
        </span>
      );
    },
  },
];
