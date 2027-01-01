import type { Table } from "@tanstack/react-table";
import { cn } from "@repo/utils";
import { ArrowDown, ArrowUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ONLY_IN_LIST } from "@/lib/data-table/list-or-table";

export function ListSort<TData>({ table }: { table: Table<TData> }) {
  const sortable = table.getAllColumns().filter((column) => column.getCanSort());
  if (sortable.length === 0) return null;

  const [current] = table.getState().sorting;
  const sortBy = (id: string, desc: boolean) => table.setSorting([{ id, desc }]);
  const Direction = current?.desc ? ArrowDown : ArrowUp;

  return (
    <div className={cn("flex items-center gap-2", ONLY_IN_LIST)}>
      <Select value={current?.id ?? ""} onValueChange={(id) => sortBy(id, false)}>
        <SelectTrigger aria-label="Sort by" className="min-w-0 flex-1">
          <span className="text-muted-foreground">Sort by</span>
          <span className="mr-auto">
            <SelectValue />
          </span>
        </SelectTrigger>
        <SelectContent>
          {sortable.map(({ id, columnDef }) => (
            <SelectItem key={id} value={id}>
              {typeof columnDef.header === "string" ? columnDef.header : id}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {current && (
        <Button
          variant="outline"
          size="icon"
          aria-label={
            current.desc ? "Descending. Change to ascending" : "Ascending. Change to descending"
          }
          onClick={() => sortBy(current.id, !current.desc)}
        >
          <Direction aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
