"use client";

import { type Table } from "@tanstack/react-table";
import { Settings2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchInput } from "@/components/data-table/search-input";

interface DataTableToolbarProps<TData> {
  table: Table<TData>;
  /** When provided, delegates filtering to the server instead of using TanStack client-side filter. */
  onGlobalFilterChange?: (value: string) => void;
  enableGlobalFilter?: boolean;
  /** Set to false to hide the column visibility toggle. Toolbar-internal; not wired through DataTable props. */
  enableColumnVisibility?: boolean;
}

export function DataTableToolbar<TData>({
  table,
  onGlobalFilterChange,
  enableGlobalFilter = true,
  enableColumnVisibility = true,
}: DataTableToolbarProps<TData>) {
  return (
    <div className="flex min-w-0 items-center justify-between">
      {enableGlobalFilter && (
        <SearchInput
          onChange={onGlobalFilterChange ?? ((v) => table.setGlobalFilter(v))}
          aria-label="Search table"
        />
      )}

      {enableColumnVisibility && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="ml-auto">
              <Settings2 className="mr-2 size-4" />
              Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {table
              .getAllColumns()
              .filter((column) => column.getCanHide())
              .map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  className="capitalize"
                  checked={column.getIsVisible()}
                  onCheckedChange={(value) => column.toggleVisibility(!!value)}
                >
                  {column.id}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
