import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { getQueryClient } from "@/lib/get-query-client";
import { appSettingsQueryOptions, legalPagesQueryOptions } from "@repo/hooks";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage notifications and legal pages.",
  openGraph: {
    title: "Settings",
    description: "Manage notifications and legal pages.",
  },
};

export default async function AdminSettingsPage() {
  await requireRole("admin");

  const queryClient = getQueryClient();
  const supabase = await createClient();

  const [{ appName }] = await Promise.all([
    getPublicAppSettings(),
    queryClient.prefetchQuery(appSettingsQueryOptions(supabase)),
    queryClient.prefetchQuery(legalPagesQueryOptions(supabase)),
  ]);

  return (
    <PageShell title="Settings" description="Manage notifications and legal pages.">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AdminSettingsTabs initialAppName={appName} />
      </HydrationBoundary>
    </PageShell>
  );
}
