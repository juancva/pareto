"use client";

import type { Column } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@blueprint/utils";

interface DataTableColumnHeaderProps<TData, TValue> extends React.ComponentPropsWithoutRef<"div"> {
  column: Column<TData, TValue>;
  title: string;
}

export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
  ...props
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return (
      <div className={cn(className)} {...props}>
        {title}
      </div>
    );
  }

  const sorted = column.getIsSorted();

  return (
    <div className={cn("flex items-center gap-1", className)} {...props}>
      <Button
        variant="ghost"
        size="sm"
        className="data-[state=open]:bg-accent -ml-2 h-8"
        onClick={() => column.toggleSorting(sorted === "asc")}
      >
        <span>{title}</span>
        {sorted === "desc" ? (
          <ArrowDown className="ml-1 size-4" />
        ) : sorted === "asc" ? (
          <ArrowUp className="ml-1 size-4" />
        ) : (
          <ChevronsUpDown className="ml-1 size-4" />
        )}
      </Button>
    </div>
  );
}
