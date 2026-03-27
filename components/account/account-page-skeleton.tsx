import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

function SectionSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <section className="space-y-4">
      <Skeleton className="h-6 w-32" />
      <div className="space-y-3">
        {Array.from({ length: lines }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </section>
  );
}

function AccountPageSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <SectionSkeleton lines={3} />
      <Separator />
      <SectionSkeleton lines={1} />
      <Separator />
      <SectionSkeleton lines={1} />
      <Separator />
      <SectionSkeleton lines={1} />
      <Separator />
      <SectionSkeleton lines={1} />
    </div>
  );
}

export { AccountPageSkeleton };
