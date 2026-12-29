import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ACCOUNT_TABS, type AccountTab } from "@/lib/routes";

const TAB_TRIGGER_WIDTHS: Record<AccountTab, string> = {
  profile: "w-24",
  security: "w-24",
  appearance: "w-32",
};

function ThemeOptionsSkeleton() {
  return (
    <div className="grid max-w-md grid-cols-1 gap-4 sm:grid-cols-3">
      <Skeleton className="h-[104px] rounded-md" />
      <Skeleton className="h-[104px] rounded-md" />
      <Skeleton className="h-[104px] rounded-md" />
    </div>
  );
}

function ProfileFormSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only">Loading profile</span>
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
    </div>
  );
}

function ProfileTabSkeleton() {
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent>
        <ProfileFormSkeleton />
      </CardContent>
    </Card>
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

export { AccountPageSkeleton, ProfileFormSkeleton, SecurityTabSkeleton, ThemeOptionsSkeleton };
