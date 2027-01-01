"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { cn } from "@repo/utils";

import { TableSkeleton } from "@/components/data-table/data-table-skeleton";
import { LateSkeleton } from "@/components/late-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import type { ToolbarShape } from "@/lib/data-table/toolbar-shapes";

interface TablePageSkeletonProps<TData, TValue> {
  hasTabs?: boolean;
  toolbar: ToolbarShape;
  columns: ColumnDef<TData, TValue>[];
}

export function TablePageSkeleton<TData, TValue>({
  hasTabs = false,
  toolbar,
  columns,
}: TablePageSkeletonProps<TData, TValue>) {
  return (
    <LateSkeleton label="Loading page">
      {hasTabs && <Skeleton className="h-9 w-64" />}
      <div className="@container">
        <div className={toolbar.row}>
          {Object.entries(toolbar.slots).map(([slot, className]) => (
            <Skeleton key={slot} className={cn("h-9 w-full", className)} />
          ))}
        </div>
      </div>
      <TableSkeleton columns={columns} />
    </LateSkeleton>
  );
}
