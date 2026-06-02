import { Suspense } from "react";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { requireActiveUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";
import { profileQueryOptions } from "@pareto/hooks";
import { AccountPageSkeleton } from "@/components/account/account-page-skeleton";
import { AccountTabs } from "@/components/account/account-tabs";
import { PageShell } from "@/components/page-shell";
import type { AccountTab } from "@/lib/routes";

interface AccountSettingsViewProps {
  activeTab: AccountTab;
  basePath: string;
}

async function AccountContent({ activeTab, basePath }: AccountSettingsViewProps) {
  const { profile } = await requireActiveUser();

  // Prefetch profile into the server QueryClient so the client HydrationBoundary
  // seeds the cache before ProfileForm mounts. Without this, the client cache
  // can be warm (staleTime STABLE = 5 min) while the server always starts cold,
  // causing a hydration mismatch (server: <div aria-busy>, client: <form>).
  // Pattern: identical to apps/web/app/(app)/admin/users/page.tsx.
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
    <PageShell
      title="Account"
      description="Manage your profile, security, and account settings."
      maxWidth="2xl"
    >
      <Suspense fallback={<AccountPageSkeleton />}>
        <AccountContent activeTab={activeTab} basePath={basePath} />
      </Suspense>
    </PageShell>
  );
}
