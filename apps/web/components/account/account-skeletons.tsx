import { LateSkeleton } from "@/components/late-skeleton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function ThemeOptionsSkeleton() {
  return (
    <LateSkeleton label="Loading the theme">
      <div className="grid max-w-md grid-cols-1 gap-4 sm:grid-cols-3">
        <Skeleton className="h-[104px] rounded-md" />
        <Skeleton className="h-[104px] rounded-md" />
        <Skeleton className="h-[104px] rounded-md" />
      </div>
    </LateSkeleton>
  );
}

export function ProfileFormSkeleton() {
  return (
    <LateSkeleton label="Loading profile">
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 rounded-full" />
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="grid gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="grid gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-9 w-28" />
      </div>
    </LateSkeleton>
  );
}

function SecurityCardHeaderSkeleton() {
  return (
    <CardHeader>
      <div className="flex items-start justify-between gap-4">
        <div className="flex w-full flex-col gap-1.5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-full max-w-sm" />
        </div>
        <Skeleton className="h-8 w-18" />
      </div>
    </CardHeader>
  );
}

export function SecurityTabSkeleton() {
  return (
    <LateSkeleton label="Loading your security settings">
      <Card className="max-w-2xl">
        <SecurityCardHeaderSkeleton />
      </Card>
      <Card className="max-w-2xl">
        <SecurityCardHeaderSkeleton />
        <CardContent>
          <Skeleton className="h-5 w-64" />
        </CardContent>
      </Card>
    </LateSkeleton>
  );
}
