import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  return (
    <div
      role="status"
      className="mx-auto flex w-full max-w-7xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8"
    >
      <span className="sr-only">Loading page</span>
      <div>
        <Skeleton className="h-8 w-40 md:h-9" />
        <Skeleton className="mt-1 h-6 w-full max-w-sm" />
      </div>
      <Separator />
      <Skeleton className="h-9 w-full max-w-xs" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
