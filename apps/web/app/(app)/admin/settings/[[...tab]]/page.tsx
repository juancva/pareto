import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { AdminSettingsTabs } from "@/components/admin/admin-settings-tabs";
import { PageShell } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { getQueryClient } from "@/lib/get-query-client";
import {
  ADMIN_ROUTES,
  ADMIN_SETTINGS_TAB_LABELS,
  DEFAULT_ADMIN_SETTINGS_TAB,
  isAdminSettingsTab,
} from "@/lib/routes";
import {
  appSettingsQueryOptions,
  legalPagesQueryOptions,
  notificationFlagsQueryOptions,
} from "@repo/hooks";

const DESCRIPTION = "Manage the app name, sign-in methods, notifications and legal pages.";

interface PageProps {
  params: Promise<{ tab?: string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const tab = (await params).tab?.[0] ?? DEFAULT_ADMIN_SETTINGS_TAB;
  const title = isAdminSettingsTab(tab)
    ? `Settings – ${ADMIN_SETTINGS_TAB_LABELS[tab]}`
    : "Settings";
  return { title, description: DESCRIPTION, openGraph: { title, description: DESCRIPTION } };
}

export default async function AdminSettingsPage({ params }: PageProps) {
  await requireRole("admin");

  const tab = (await params).tab?.[0];
  if (!tab) redirect(`${ADMIN_ROUTES.settings}/${DEFAULT_ADMIN_SETTINGS_TAB}`);
  if (!isAdminSettingsTab(tab)) notFound();

  const queryClient = getQueryClient();
  const supabase = await createClient();

  const prefetch = {
    general: () => queryClient.prefetchQuery(appSettingsQueryOptions(supabase)),
    legal: () => queryClient.prefetchQuery(legalPagesQueryOptions(supabase)),
    notifications: () => queryClient.prefetchQuery(notificationFlagsQueryOptions(supabase)),
  };
  const [{ appName }] = await Promise.all([getPublicAppSettings(), prefetch[tab]()]);

  return (
    <PageShell title="Settings" description={DESCRIPTION}>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AdminSettingsTabs activeTab={tab} initialAppName={appName} />
      </HydrationBoundary>
    </PageShell>
  );
}
