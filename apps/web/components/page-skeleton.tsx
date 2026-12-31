import { LateSkeleton } from "@/components/late-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8 lg:py-8">
      <LateSkeleton label="Loading page">
        <Skeleton className="h-8 w-40 md:h-9" />
        <Skeleton className="h-6 w-full max-w-sm" />
        <Skeleton className="h-72 w-full" />
      </LateSkeleton>
    </div>
  );
}
