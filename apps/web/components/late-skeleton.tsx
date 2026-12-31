import type { ReactNode } from "react";

interface LateSkeletonProps {
  label: string;
  children: ReactNode;
}

export function LateSkeleton({ label, children }: LateSkeletonProps) {
  return (
    <div role="status" className="min-w-0">
      <span className="sr-only">{label}</span>
      <div
        aria-hidden="true"
        className="animate-in fade-in fill-mode-backwards flex min-w-0 flex-col gap-4 delay-300 duration-150"
      >
        {children}
      </div>
    </div>
  );
}
