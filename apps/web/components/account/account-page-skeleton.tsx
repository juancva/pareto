import { Skeleton } from "@/components/ui/skeleton";

function AccountPageSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      {/* Tab triggers row */}
      <div className="flex gap-2">
        <Skeleton className="h-9 w-24 rounded-md" />
        <Skeleton className="h-9 w-24 rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
      </div>

      {/* Card skeleton — mirrors Card with border/header/content chrome */}
      <div className="rounded-lg border p-6">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

export { AccountPageSkeleton };
