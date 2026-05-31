import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  ACCOUNT_TAB_LABELS,
  DEFAULT_ACCOUNT_TAB,
  isAccountTab,
} from "@/lib/routes";
import { AccountSettingsView } from "@/components/account/account-settings-view";

const BASE_PATH = "/account";

interface PageProps {
  params: Promise<{ tab?: string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tab } = await params;
  const t = tab?.[0];
  const label = t && isAccountTab(t) ? ACCOUNT_TAB_LABELS[t] : ACCOUNT_TAB_LABELS[DEFAULT_ACCOUNT_TAB];
  const description =
    "Manage your profile, email address, password, active sessions, and account preferences all in one place.";
  return {
    title: `Account – ${label}`,
    description,
    openGraph: { title: `Account – ${label}`, description },
  };
}

export default async function AccountPage({ params }: PageProps) {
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
