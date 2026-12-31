"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LocalDateTime, RelativeTime } from "@/components/viewer-time";
import { useMinuteClock } from "@/lib/hooks/use-minute-clock";

const ACTIVE_FOR_MS = 2 * 60_000;

export function TimestampCell({ iso, activeNow }: { iso: string | null; activeNow?: boolean }) {
  const now = useMinuteClock();
  if (!iso) {
    return <span className="text-muted-foreground/60 text-sm">—</span>;
  }
  const isActiveNow = activeNow && now !== null && now - Date.parse(iso) < ACTIVE_FOR_MS;
  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        className="text-muted-foreground focus-visible:ring-ring relative z-10 inline-flex cursor-default items-center gap-2 rounded-sm text-sm focus-visible:ring-2 focus-visible:outline-none"
      >
        {isActiveNow ? (
          <>
            <span aria-hidden="true" className="bg-success size-2 shrink-0 rounded-full" />
            Active now
          </>
        ) : (
          <RelativeTime iso={iso} />
        )}
      </TooltipTrigger>
      <TooltipContent>
        <p>
          <LocalDateTime iso={iso} />
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
