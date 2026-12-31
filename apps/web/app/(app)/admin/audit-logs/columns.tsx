"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";
import { cn, personName } from "@repo/utils";
import { AuditActor, auditActor } from "@/components/admin/audit-log/audit-actor";
import { ListDetails } from "@/components/data-table/list-details";
import { RowButton } from "@/components/row-button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AuditLogEntry } from "@repo/hooks";
import { auditActionLabel, entityTypeLabel } from "@/lib/audit/types";
import { LocalDateTime } from "@/components/viewer-time";
import { ONLY_IN_LIST, ONLY_IN_TABLE } from "@/lib/data-table/list-or-table";

type OnOpen = (entry: AuditLogEntry, openedFrom: HTMLElement) => void;

function actorName(entry: AuditLogEntry): string {
  const actor = auditActor(entry);
  return actor ? personName(actor) : "System";
}

function OpeningCell({ entry, onOpen }: { entry: AuditLogEntry; onOpen: OnOpen }) {
  const time = <LocalDateTime iso={entry.createdAt} />;
  return (
    <>
      <RowButton onClick={(event) => onOpen(entry, event.currentTarget)}>
        <span className={cn("text-sm font-medium whitespace-normal", ONLY_IN_LIST)}>
          {auditActionLabel(entry.action)}
        </span>
        <span className={cn("text-muted-foreground text-sm whitespace-nowrap", ONLY_IN_TABLE)}>
          {time}
        </span>
      </RowButton>
      <ListDetails>
        <span className="wrap-anywhere">{actorName(entry)}</span>
        <span>{time}</span>
      </ListDetails>
    </>
  );
}

export const columnsFor = (onOpen: OnOpen): ColumnDef<AuditLogEntry>[] => [
  {
    id: "timestamp",
    header: "Timestamp",
    enableSorting: false,
    cell: ({ row }) => <OpeningCell entry={row.original} onOpen={onOpen} />,
  },
  {
    id: "user",
    meta: { showsFrom: "table" },
    enableSorting: false,
    header: "User",
    cell: ({ row }) => (
      <div className="min-w-40">
        <AuditActor entry={row.original} />
      </div>
    ),
  },
  {
    id: "action",
    meta: { showsFrom: "table" },
    enableSorting: false,
    header: "Action",
    cell: ({ row }) => (
      <Badge variant="secondary" className="pointer-events-none">
        {auditActionLabel(row.original.action)}
      </Badge>
    ),
  },
  {
    id: "entity",
    meta: { showsFrom: "wide-table" },
    enableSorting: false,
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
    enableSorting: false,
    header: () => <span className="sr-only">Actions</span>,
    cell: () => <ChevronRight className="text-muted-foreground size-4" />,
  },
];
