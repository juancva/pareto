"use client";

import { usePathname } from "next/navigation";

import { SecurityTabSkeleton } from "@/components/account/account-skeletons";
import { CardSkeleton } from "@/components/card-skeleton";
import { PageShell } from "@/components/page-shell";
import { RouteTabs } from "@/components/route-tabs";
import { ACCOUNT_PAGE } from "@/lib/pages";
import { ACCOUNT_TAB_LABELS, DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";

export function AccountLoading({ basePath }: { basePath: string }) {
  const tab = usePathname().slice(basePath.length + 1);
  const activeTab = isAccountTab(tab) ? tab : DEFAULT_ACCOUNT_TAB;
  return (
    <PageShell {...ACCOUNT_PAGE}>
      <RouteTabs
        aria-label="Account settings"
        labels={ACCOUNT_TAB_LABELS}
        activeTab={activeTab}
        basePath={basePath}
      >
        {activeTab === "security" ? <SecurityTabSkeleton /> : <CardSkeleton />}
      </RouteTabs>
    </PageShell>
  );
}
