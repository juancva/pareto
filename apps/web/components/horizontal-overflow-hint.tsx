import { ChevronsLeft, ChevronsRight } from "lucide-react";

import { cn } from "@blueprint/utils";

interface HorizontalOverflowHintProps {
  id?: string;
  className?: string;
}

/**
 * Shown above a horizontally scrollable region when content is wider than the viewport.
 * Pair with `useHorizontalOverflow` so it only renders when overflow is meaningful (pixel threshold in the hook).
 * Chevrons read as horizontal affordance; copy stays **Scroll** between them.
 */
export function HorizontalOverflowHint({ id, className }: HorizontalOverflowHintProps) {
  return (
    <div
      id={id}
      aria-hidden="true"
      className={cn(
        "text-muted-foreground m-0 flex items-center justify-center gap-0.5 px-2 py-0.5 text-center text-xs leading-none whitespace-nowrap select-none",
        className,
      )}
    >
      <ChevronsLeft className="size-4 shrink-0" />
      <span>Scroll</span>
      <ChevronsRight className="size-4 shrink-0" />
    </div>
  );
}
