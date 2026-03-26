"use client";

import { useCallback, useEffect, useState } from "react";
import { type Table } from "@tanstack/react-table";
import { Settings2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface DataTableToolbarProps<TData> {
  table: Table<TData>;
  /** When provided, delegates filtering to the server instead of using TanStack client-side filter. */
  onGlobalFilterChange?: (value: string) => void;
  enableGlobalFilter?: boolean;
  enableColumnVisibility?: boolean;
}

export function DataTableToolbar<TData>({
  table,
  onGlobalFilterChange,
  enableGlobalFilter = true,
  enableColumnVisibility = true,
}: DataTableToolbarProps<TData>) {
  const [filterValue, setFilterValue] = useState("");

  const debouncedFilter = useCallback(
    (value: string) => {
      if (onGlobalFilterChange) {
        onGlobalFilterChange(value);
      } else {
        table.setGlobalFilter(value);
      }
    },
    [onGlobalFilterChange, table],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      debouncedFilter(filterValue);
    }, 300);
    return () => clearTimeout(timer);
  }, [filterValue, debouncedFilter]);

  return (
    <div className="flex items-center justify-between py-4">
      {enableGlobalFilter && (
        <Input
          placeholder="Search..."
          value={filterValue}
          onChange={(e) => setFilterValue(e.target.value)}
          className="max-w-sm"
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
