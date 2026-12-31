"use client";

import type { ColumnDef } from "@tanstack/react-table";

import { TableSkeleton } from "@/components/data-table/data-table-skeleton";
import { LateSkeleton } from "@/components/late-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

interface TablePageSkeletonProps<TData, TValue> {
  hasTabs?: boolean;
  controlCount?: number;
  columns: ColumnDef<TData, TValue>[];
}

export function TablePageSkeleton<TData, TValue>({
  hasTabs = false,
  controlCount = 1,
  columns,
}: TablePageSkeletonProps<TData, TValue>) {
  return (
    <LateSkeleton label="Loading page">
      {hasTabs && <Skeleton className="h-9 w-64" />}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Skeleton className="col-span-2 h-9 sm:w-40 sm:max-w-sm sm:grow" />
        {Array.from({ length: controlCount }, (_, control) => (
          <Skeleton key={control} className="h-9 sm:w-36" />
        ))}
      </div>
      <TableSkeleton columns={columns} />
    </LateSkeleton>
  );
}
