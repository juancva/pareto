import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  ACCOUNT_TAB_LABELS,
  DEFAULT_ACCOUNT_TAB,
  isAccountTab,
} from "@/lib/routes";
import { AccountSettingsView } from "@/components/account/account-settings-view";

/**
 * Portal twin of the area-relative Account route (admin twin: admin/account/[[...tab]]/page.tsx).
 * Both render the same AccountSettingsView so the user stays in their current shell
 * (portal vs admin); only metadata differs. Do NOT merge the twins: which one a nav
 * link targets is resolved once in useNavState (accountUrl), never inlined here.
 * This twin inherits the (app) layout's requireActiveUser() gate automatically.
 * Pattern: agent-os/standards/frontend/navigation-patterns.md (Pattern 5).
 */

const BASE_PATH = "/portal/account";

interface PageProps {
  params: Promise<{ tab?: string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tab } = await params;
  const t = tab?.[0];
  const label = t && isAccountTab(t) ? ACCOUNT_TAB_LABELS[t] : ACCOUNT_TAB_LABELS[DEFAULT_ACCOUNT_TAB];
  const description =
    "Manage your account: update your profile, security settings, and appearance preferences.";
  return {
    title: `Account – ${label}`,
    description,
    openGraph: { title: `Account – ${label}`, description },
  };
}

export default async function PortalAccountPage({ params }: PageProps) {
  const { tab } = await params;
  const activeTab = tab?.[0];

  if (!activeTab) {
    redirect(`${BASE_PATH}/${DEFAULT_ACCOUNT_TAB}`);
  }

  if (!isAccountTab(activeTab)) {
    notFound();
  }

  return <AccountSettingsView activeTab={activeTab} basePath={BASE_PATH} />;
}
