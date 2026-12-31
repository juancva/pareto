import { Skeleton } from "@/components/ui/skeleton";
import {
  TableWithOverflowHint,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ROW_COUNT = 5;

export type CellClasses = readonly (string | undefined)[];

interface SkeletonRowsProps {
  cellClasses: CellClasses;
  rowCount?: number;
}

export function SkeletonRows({ cellClasses, rowCount = ROW_COUNT }: SkeletonRowsProps) {
  return Array.from({ length: rowCount }, (_, row) => (
    <TableRow key={row} suppressHover aria-hidden="true">
      {cellClasses.map((className, cell) => (
        <TableCell key={cell} className={className}>
          <Skeleton className="my-2 h-4 w-full" />
        </TableCell>
      ))}
    </TableRow>
  ));
}

export function DataTableSkeleton({ cellClasses }: { cellClasses: CellClasses }) {
  return (
    <TableWithOverflowHint>
      <TableHeader>
        <TableRow suppressHover>
          {cellClasses.map((className, cell) => (
            <TableHead key={cell} className={className}>
              <Skeleton className="h-4 w-20" />
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        <SkeletonRows cellClasses={cellClasses} />
      </TableBody>
    </TableWithOverflowHint>
  );
}
