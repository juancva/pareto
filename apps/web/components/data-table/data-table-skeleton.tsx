import type { ColumnDef } from "@tanstack/react-table";

import { LateSkeleton } from "@/components/late-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TableWithOverflowHint,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cellClassesOf, TABLE_ONLY_HEADER } from "@/lib/data-table/list-or-table";

const ROW_COUNT = 5;

interface SkeletonRowsProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  rowCount?: number;
}

export function SkeletonRows<TData, TValue>({
  columns,
  rowCount = ROW_COUNT,
}: SkeletonRowsProps<TData, TValue>) {
  return Array.from({ length: rowCount }, (_, row) => (
    <TableRow key={row} suppressHover aria-hidden="true">
      {cellClassesOf(columns).map((className, cell) => (
        <TableCell key={cell} className={className}>
          <Skeleton className="my-2 h-4 w-full" />
        </TableCell>
      ))}
    </TableRow>
  ));
}

interface TableSkeletonProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
}

export function TableSkeleton<TData, TValue>({ columns }: TableSkeletonProps<TData, TValue>) {
  return (
    <div className="@container">
      <TableWithOverflowHint>
        <TableHeader className={TABLE_ONLY_HEADER}>
          <TableRow suppressHover>
            {cellClassesOf(columns).map((className, cell) => (
              <TableHead key={cell} className={className}>
                <Skeleton className="h-4 w-20" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <SkeletonRows columns={columns} />
        </TableBody>
      </TableWithOverflowHint>
    </div>
  );
}

export function DataTableSkeleton<TData, TValue>(props: TableSkeletonProps<TData, TValue>) {
  return (
    <LateSkeleton label="Loading">
      <TableSkeleton {...props} />
    </LateSkeleton>
  );
}
