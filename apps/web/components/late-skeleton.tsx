import type { ReactNode } from "react";
import { cn } from "@repo/utils";

export const SHOWN_LATE = "animate-in fade-in fill-mode-backwards delay-300 duration-150";

interface LateSkeletonProps {
  label: string;
  children: ReactNode;
}

export function LateSkeleton({ label, children }: LateSkeletonProps) {
  return (
    <div role="status" className="min-w-0">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={cn("flex min-w-0 flex-col gap-4", SHOWN_LATE)}>
        {children}
      </div>
    </div>
  );
}
