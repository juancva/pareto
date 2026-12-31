import { ChevronsLeft, ChevronsRight } from "lucide-react";

export function HorizontalOverflowHint({ id }: { id: string }) {
  return (
    <div
      id={id}
      aria-hidden="true"
      className="text-muted-foreground m-0 flex items-center justify-center gap-0.5 px-2 py-0.5 text-center text-xs leading-none whitespace-nowrap select-none"
    >
      <ChevronsLeft className="size-4 shrink-0" />
      <span>Scroll</span>
      <ChevronsRight className="size-4 shrink-0" />
    </div>
  );
}
