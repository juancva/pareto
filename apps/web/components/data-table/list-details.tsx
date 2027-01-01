import type { ReactNode } from "react";
import { cn } from "@repo/utils";

import { ONLY_IN_LIST } from "@/lib/data-table/list-or-table";

export function ListDetails({ children }: { children: ReactNode }) {
  return (
    <span
      className={cn(
        "text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs whitespace-normal",
        ONLY_IN_LIST,
      )}
    >
      {children}
    </span>
  );
}
