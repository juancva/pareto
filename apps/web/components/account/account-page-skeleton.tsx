import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ACCOUNT_TABS, type AccountTab } from "@/lib/routes";

/**
 * Suspense fallback for AccountContent, shaped per tab so the skeleton mirrors
 * the content that will land (standard: frontend/loading-skeleton-patterns).
 * Uses the Card component directly so border-radius/spacing tracks the design
 * system automatically (no raw div approximation that would drift on token changes).
 */

/** Approximates the rendered width of each tab trigger label. */
const TAB_TRIGGER_WIDTHS: Record<AccountTab, string> = {
  profile: "w-24",
  security: "w-24",
  appearance: "w-32",
};

/**
 * 3-box grid mirroring the theme RadioGroup options (Light/Dark/System).
 * Shared by AppearanceSettings' mounted gate and the appearance tab skeleton
 * so both loading states stay identical to the landed content.
 * h-[104px] matches the measured option height (border-2 + p-4 + icon + label)
 * to avoid layout shift when the real options land.
 */
function ThemeOptionsSkeleton() {
  return (
    <div className="grid max-w-md grid-cols-1 gap-4 sm:grid-cols-3">
      <Skeleton className="h-[104px] rounded-md" />
      <Skeleton className="h-[104px] rounded-md" />
      <Skeleton className="h-[104px] rounded-md" />
    </div>
  );
}

/** Mirrors AccountTabs' profile tab: Card > header > avatar row + 2 fields + save. */
function ProfileTabSkeleton() {
  return (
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
  );
}

/** Header row shared by both security cards: title + description, action button on the right. */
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

/** Mirrors AccountTabs' security tab: Password card + Email card (with current-address line). */
function SecurityTabSkeleton() {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Card>
        <SecurityCardHeaderSkeleton />
      </Card>
      <Card>
        <SecurityCardHeaderSkeleton />
        <CardContent>
          <Skeleton className="h-5 w-64" />
        </CardContent>
      </Card>
    </div>
  );
}

/** Mirrors AppearanceSettings: Card > header > theme options grid. */
function AppearanceTabSkeleton() {
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-full max-w-lg" />
      </CardHeader>
      <CardContent>
        <ThemeOptionsSkeleton />
      </CardContent>
    </Card>
  );
}

const TAB_SKELETONS: Record<AccountTab, () => React.JSX.Element> = {
  profile: ProfileTabSkeleton,
  security: SecurityTabSkeleton,
  appearance: AppearanceTabSkeleton,
};

function AccountPageSkeleton({ activeTab }: { activeTab: AccountTab }) {
  const TabSkeleton = TAB_SKELETONS[activeTab];
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <div className="flex gap-2">
        {ACCOUNT_TABS.map((tab) => (
          <Skeleton key={tab} className={`h-9 rounded-md ${TAB_TRIGGER_WIDTHS[tab]}`} />
        ))}
      </div>
      <TabSkeleton />
    </div>
  );
}

export { AccountPageSkeleton, ThemeOptionsSkeleton };
