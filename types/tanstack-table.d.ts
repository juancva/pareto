import type { RowData } from "@tanstack/table-core";

declare module "@tanstack/table-core" {
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Hide column below Tailwind `md` (768px); avoids horizontal cramming on narrow viewports. */
    hideBelowMd?: boolean;
  }
}
