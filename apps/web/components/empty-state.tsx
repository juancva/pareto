import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@repo/utils";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

const TILE = "bg-card absolute top-1 size-11 rounded-xl border shadow-xs";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  isPageHeading?: boolean;
  className?: string;
  children?: ReactNode;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  isPageHeading = false,
  className,
  children,
}: EmptyStateProps) {
  return (
    <Empty className={cn("whitespace-normal", className)}>
      <EmptyHeader>
        <EmptyMedia>
          <div aria-hidden="true" className="relative h-14 w-28">
            <span className={cn(TILE, "left-2 -rotate-12")} />
            <span className={cn(TILE, "right-2 rotate-12")} />
            <span className="bg-card text-primary-text absolute top-0 left-1/2 flex size-12 -translate-x-1/2 items-center justify-center rounded-xl border shadow-sm">
              <Icon className="size-5" />
            </span>
          </div>
        </EmptyMedia>
        <EmptyTitle
          className="max-w-full break-words"
          {...(isPageHeading && { role: "heading", "aria-level": 1 })}
        >
          {title}
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  );
}
