import { Skeleton } from "@/components/ui/skeleton";
import {
  TableWithOverflowHint,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface DataTableSkeletonProps {
  /** Number of columns to render skeleton cells for. */
  columnCount: number;
  /** Number of skeleton rows. Defaults to 5. */
  rowCount?: number;
  /** Show a skeleton header row matching the real table header. Defaults to true. */
  showHeader?: boolean;
}

export function DataTableSkeleton({
  columnCount,
  rowCount = 5,
  showHeader = true,
}: DataTableSkeletonProps) {
  return (
    <TableWithOverflowHint>
      {showHeader && (
        <TableHeader>
          <TableRow suppressHover>
            {Array.from({ length: columnCount }).map((_, i) => (
              <TableHead key={i}>
                <Skeleton className="h-4 w-20" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
      )}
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
