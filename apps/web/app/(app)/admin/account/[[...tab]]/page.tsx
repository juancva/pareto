import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ACCOUNT_TABS, DEFAULT_ACCOUNT_TAB, type AccountTab } from "@/lib/routes";
import { AccountSettingsView } from "@/components/account/account-settings-view";

/**
 * Admin twin of the area-relative Account route (portal twin: portal/account/[[...tab]]/page.tsx).
 * Both render the same AccountSettingsView so the user stays in their current shell
 * (portal vs admin); only metadata differs. Do NOT merge the twins: which one a nav
 * link targets is resolved once in useNavState (accountUrl), never inlined here.
 * This twin inherits the admin layout's requireRole("admin") gate automatically.
 * Pattern: agent-os/standards/frontend/navigation-patterns.md (Pattern 5).
 */

const BASE_PATH = "/admin/account";

interface PageProps {
  params: Promise<{ tab?: string[] }>;
}

export const metadata: Metadata = {
  title: "Account",
  description:
    "Manage your account: update your profile, security settings, and appearance preferences without leaving the admin area.",
  openGraph: {
    title: "Account",
    description:
      "Manage your account: update your profile, security settings, and appearance preferences without leaving the admin area.",
  },
};

export default async function AdminAccountPage({ params }: PageProps) {
  const { tab } = await params;
  const activeTab = tab?.[0];

  if (!activeTab) {
    redirect(`${BASE_PATH}/${DEFAULT_ACCOUNT_TAB}`);
  }

  if (!(ACCOUNT_TABS as readonly string[]).includes(activeTab)) {
    notFound();
  }

  return <AccountSettingsView activeTab={activeTab as AccountTab} basePath={BASE_PATH} />;
}
