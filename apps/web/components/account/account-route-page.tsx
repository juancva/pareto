import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ACCOUNT_TAB_LABELS, DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";
import { AccountSettingsView } from "@/components/account/account-settings-view";

export interface AccountPageProps {
  params: Promise<{ tab?: string[] }>;
}

export async function accountMetadata({ params }: AccountPageProps): Promise<Metadata> {
  const tab = (await params).tab?.[0] ?? "";
  return {
    title: `Account – ${ACCOUNT_TAB_LABELS[isAccountTab(tab) ? tab : DEFAULT_ACCOUNT_TAB]}`,
    description:
      "Manage your account: update your profile, security settings, and appearance preferences.",
  };
}

export async function AccountRoutePage({
  params,
  basePath,
}: AccountPageProps & { basePath: string }) {
  const [activeTab, ...rest] = (await params).tab ?? [];

  if (!activeTab) {
    redirect(`${basePath}/${DEFAULT_ACCOUNT_TAB}`);
  }

  if (!isAccountTab(activeTab) || rest.length > 0) {
    notFound();
  }

  return <AccountSettingsView activeTab={activeTab} basePath={basePath} />;
}
