/** Tailwind responsive hide class for table header/cells (mobile width relief). */
export function columnMetaResponsiveHideClass(meta: unknown): string | undefined {
  if (!meta || typeof meta !== "object") return undefined;
  const m = meta as { hideBelowSm?: boolean; hideBelowMd?: boolean; hideBelowLg?: boolean };
  if (m.hideBelowLg) return "hidden lg:table-cell";
  if (m.hideBelowMd) return "hidden md:table-cell";
  if (m.hideBelowSm) return "hidden sm:table-cell";
  return undefined;
}
