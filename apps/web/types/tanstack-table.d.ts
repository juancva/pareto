import type { RowData } from "@tanstack/table-core";

declare module "@tanstack/table-core" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Hide column below Tailwind `sm` (640px). */
    hideBelowSm?: boolean;
    /** Hide column below Tailwind `md` (768px); avoids horizontal cramming on narrow viewports. */
    hideBelowMd?: boolean;
    /** Hide column below Tailwind `lg` (1024px). */
    hideBelowLg?: boolean;
  }
}
