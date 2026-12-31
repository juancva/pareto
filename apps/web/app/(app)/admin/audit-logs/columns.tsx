"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";
import { cn } from "@repo/utils";
import { AuditActor } from "@/components/admin/audit-log/audit-actor";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AuditLogEntry } from "@repo/hooks";
import { auditActionLabel, entityTypeLabel } from "@/lib/audit/types";
import { LocalDateTime } from "@/components/viewer-time";

export const columns: ColumnDef<AuditLogEntry>[] = [
  {
    id: "timestamp",
    header: "Timestamp",
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm whitespace-nowrap">
        <LocalDateTime iso={row.original.createdAt} />
      </span>
    ),
  },
  {
    id: "user",
    header: "User",
    cell: ({ row }) => (
      <div className="min-w-40">
        <AuditActor entry={row.original} />
      </div>
    ),
  },
  {
    id: "action",
    header: "Action",
    cell: ({ row }) => (
      <Badge variant="secondary" className="pointer-events-none">
        {auditActionLabel(row.original.action)}
      </Badge>
    ),
  },
  {
    id: "entity",
    header: "Entity",
    cell: ({ row }) => {
      const { entityType, entityId } = row.original;
      if (!entityType) return <span className="text-muted-foreground text-sm">N/A</span>;
      const needsTruncate = entityId && entityId.length > 12;
      const displayId = needsTruncate ? entityId.slice(0, 12) + "..." : entityId;
      const content = (
        <div
          className={cn("flex w-fit min-w-0 flex-col gap-0.5", needsTruncate && "relative z-10")}
        >
          <Badge variant="secondary" className="pointer-events-none w-fit">
            {entityTypeLabel(entityType)}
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
