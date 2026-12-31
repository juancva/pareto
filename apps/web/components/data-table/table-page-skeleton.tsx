"use client";

import type { ColumnDef } from "@tanstack/react-table";

import { TableSkeleton } from "@/components/data-table/data-table-skeleton";
import { LateSkeleton } from "@/components/late-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

interface TablePageSkeletonProps<TData, TValue> {
  hasTabs?: boolean;
  columns: ColumnDef<TData, TValue>[];
}

export function TablePageSkeleton<TData, TValue>({
  hasTabs = false,
  columns,
}: TablePageSkeletonProps<TData, TValue>) {
  return (
    <LateSkeleton label="Loading page">
      {hasTabs && <Skeleton className="h-9 w-64" />}
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-full sm:max-w-sm" />
        <Skeleton className="h-9 w-36" />
      </div>
      <TableSkeleton columns={columns} />
    </LateSkeleton>
  );
}
