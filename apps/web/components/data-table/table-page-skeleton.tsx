"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { cn } from "@repo/utils";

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
      <div className="@container">
        <div className="grid grid-cols-2 gap-2 @min-[28rem]:flex @min-[28rem]:flex-wrap">
          <Skeleton
            className={cn(
              "col-span-2 h-9 w-full @min-[44rem]:w-40 @min-[44rem]:max-w-sm @min-[44rem]:grow",
              controlCount === 1 && "@min-[28rem]:w-40 @min-[28rem]:max-w-sm @min-[28rem]:grow",
            )}
          />
          {Array.from({ length: controlCount }, (_, control) => (
            <Skeleton key={control} className="h-9 @min-[28rem]:w-36" />
          ))}
        </div>
      </div>
      <TableSkeleton columns={columns} />
    </LateSkeleton>
  );
}
