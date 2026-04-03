import { Skeleton } from "@/components/ui/skeleton";
import { TableWithOverflowHint, TableBody, TableCell, TableRow } from "@/components/ui/table";

interface DataTableSkeletonProps {
  /** Number of columns to render skeleton cells for. */
  columnCount: number;
  /** Number of skeleton rows. Defaults to 5. */
  rowCount?: number;
}

export function DataTableSkeleton({ columnCount, rowCount = 5 }: DataTableSkeletonProps) {
  return (
    <TableWithOverflowHint>
      <TableBody>
        {Array.from({ length: rowCount }).map((_, rowIndex) => (
          <TableRow key={rowIndex}>
            {Array.from({ length: columnCount }).map((_, cellIndex) => (
              <TableCell key={cellIndex}>
                <Skeleton className="h-4 w-full" />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </TableWithOverflowHint>
  );
}
