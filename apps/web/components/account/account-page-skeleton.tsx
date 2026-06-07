import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Suspense fallback for AccountContent.
 * Structure mirrors AccountTabs' profile tab: Card > CardHeader > CardContent (ProfileForm).
 * Uses the Card component directly so border-radius/spacing tracks the design system
 * automatically (no raw div approximation that would drift on token changes).
 */
function AccountPageSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <div className="flex gap-2">
        <Skeleton className="h-9 w-24 rounded-md" />
        <Skeleton className="h-9 w-24 rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
      </div>

      {/* matches Card > CardHeader > CardContent chrome so border-radius/spacing track the design system */}
      {/* max-w-2xl mirrors the real profile card cap (see content-area-layout Content Width Tiers): */}
      {/* the skeleton must not escape the content width the real panel uses. */}
      <Card className="max-w-2xl">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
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
        </CardContent>
      </Card>
    </div>
  );
}

export { AccountPageSkeleton };
