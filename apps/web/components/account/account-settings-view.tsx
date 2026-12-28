import { Suspense } from "react";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireActiveUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { profileQueryOptions } from "@repo/hooks";
import { AccountPageSkeleton } from "@/components/account/account-page-skeleton";
import { AccountTabs } from "@/components/account/account-tabs";
import { CookiePreferencesButton } from "@/components/cookie-preferences-button";
import { PageShell } from "@/components/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@repo/utils";
import type { AccountTab } from "@/lib/routes";

interface AccountSettingsViewProps {
  activeTab: AccountTab;
  basePath: string;
}

async function AccountContent({ activeTab, basePath }: AccountSettingsViewProps) {
  const { profile } = await requireActiveUser();

  const queryClient = getQueryClient();
  const supabase = await createClient();
  await queryClient.prefetchQuery(profileQueryOptions(supabase));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AccountTabs email={profile.email} activeTab={activeTab} basePath={basePath} />
    </HydrationBoundary>
  );
}

export async function AccountSettingsView({ activeTab, basePath }: AccountSettingsViewProps) {
  return (
    <PageShell title="Account" description="Manage your profile, security, and account settings.">
      <Suspense fallback={<AccountPageSkeleton activeTab={activeTab} />}>
        <AccountContent activeTab={activeTab} basePath={basePath} />
      </Suspense>
      <CookiePreferencesButton
        className={cn(buttonVariants({ variant: "link" }), "min-h-11 self-start px-0")}
      />
    </PageShell>
  );
}
