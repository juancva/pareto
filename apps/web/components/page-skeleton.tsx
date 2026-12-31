import { LateSkeleton } from "@/components/late-skeleton";
import { PAGE_CONTAINER } from "@/components/page-shell";
import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  return (
    <div className={PAGE_CONTAINER}>
      <LateSkeleton label="Loading page">
        <Skeleton className="h-8 w-40 md:h-9" />
        <Skeleton className="h-6 w-full max-w-sm" />
        <Skeleton className="h-72 w-full" />
      </LateSkeleton>
    </div>
  );
}
