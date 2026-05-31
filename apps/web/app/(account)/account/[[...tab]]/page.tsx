import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ACCOUNT_TABS, DEFAULT_ACCOUNT_TAB, type AccountTab } from "@/lib/routes";
import { AccountSettingsView } from "@/components/account/account-settings-view";

const BASE_PATH = "/account";

interface PageProps {
  params: Promise<{ tab?: string[] }>;
}

export const metadata: Metadata = {
  title: "Account",
  description:
    "Manage your profile, email address, password, active sessions, and account preferences all in one place.",
  openGraph: {
    title: "Account",
    description:
      "Manage your profile, email address, password, active sessions, and account preferences all in one place.",
  },
};

export default async function AccountPage({ params }: PageProps) {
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
