import type { RowData } from "@tanstack/table-core";

declare module "@tanstack/table-core" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    hideBelowSm?: boolean;
    hideBelowMd?: boolean;
    hideBelowLg?: boolean;
  }
}
