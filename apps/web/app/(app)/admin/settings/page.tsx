import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";
import { PageShell } from "@/components/page-shell";
import { createClient } from "@/lib/supabase/server";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { getQueryClient } from "@/lib/get-query-client";
import { legalPagesQueryOptions } from "@pareto/hooks";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage notifications and legal pages.",
  openGraph: {
    title: "Settings",
    description: "Manage notifications and legal pages.",
  },
};

export default async function AdminSettingsPage() {
  const queryClient = getQueryClient();
  const supabase = await createClient();

  // Prefetch legal pages on the server and hand them to the client via
  // HydrationBoundary. The SAME queryOptions factory feeds both the server
  // prefetch and the client useQuery, so the cached shape cannot drift (this
  // is the structural guarantee against the snake_case/camelCase bug that
  // motivated ADR canonical data-fetching).
  const [, { appName }] = await Promise.all([
    queryClient.prefetchQuery(legalPagesQueryOptions(supabase)),
    getPublicAppSettings(),
  ]);

  return (
    <PageShell title="Settings" description="Manage notifications and legal pages.">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AdminSettingsTabs initialAppName={appName} />
      </HydrationBoundary>
    </PageShell>
  );
}
