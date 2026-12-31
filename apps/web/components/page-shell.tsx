import { cn } from "@repo/utils";

import { SHOWN_LATE } from "@/components/late-skeleton";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

export const PAGE_CONTAINER =
  "mx-auto w-full max-w-7xl min-[1681px]:mx-0 px-4 py-6 lg:px-8 lg:py-8";

interface PageShellProps {
  title: string;
  description?: string;
  children: React.ReactNode;
}

export function PageShell({ title, description, children }: PageShellProps) {
  return (
    <div className={cn("flex min-w-0 flex-1 flex-col gap-6", PAGE_CONTAINER)}>
      <div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        {description ? (
          <p className="text-muted-foreground mt-1">{description}</p>
        ) : (
          <div className={SHOWN_LATE}>
            <Skeleton className="mt-1 h-6 w-full max-w-sm" />
          </div>
        )}
      </div>
      <Separator />
      {children}
    </div>
  );
}
