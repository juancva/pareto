"use client";

import type { ReactNode } from "react";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PAGE_SIZE_OPTIONS } from "@/lib/data-table/page-size";

export function scrollToTop() {
  (document.getElementById("main-content") ?? window).scrollTo({ top: 0 });
}

export function TablePaginationShell({
  summary,
  controls,
}: {
  summary: string | null;
  controls: ReactNode;
}) {
  return (
    <nav
      aria-label="Pagination"
      className="flex max-w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-2 px-2 sm:gap-x-4"
    >
      <div className="min-w-0 basis-full pr-1 lg:flex-1 lg:basis-0">
        {summary !== null && (
          <span className="text-muted-foreground block min-w-0 truncate text-xs font-normal sm:text-sm">
            {summary}
          </span>
        )}
      </div>
      <div className="flex max-w-full basis-full flex-nowrap items-center justify-between gap-2 sm:gap-4 md:gap-6 lg:shrink-0 lg:basis-auto lg:justify-end lg:gap-8">
        {controls}
      </div>
    </nav>
  );
}

export function RowsPerPageSelect({
  value,
  onValueChange,
}: {
  value: number;
  onValueChange: (value: number) => void;
}) {
  return (
    <div className="hidden items-center gap-2 lg:flex">
      <p className="text-foreground text-sm font-medium">Rows per page</p>
      <Select
        value={`${value}`}
        onValueChange={(v) => {
          onValueChange(Number(v));
          scrollToTop();
        }}
      >
        <SelectTrigger className="h-8 w-[70px]" aria-label="Rows per page">
          <SelectValue placeholder={`${value}`} />
        </SelectTrigger>
        <SelectContent side="top" align="center">
          <SelectGroup>
            {PAGE_SIZE_OPTIONS.map((size) => (
              <SelectItem key={size} value={`${size}`}>
                {size}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
