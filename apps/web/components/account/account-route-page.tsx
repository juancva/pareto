import { notFound, redirect } from "next/navigation";
import { DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";
import { AccountSettingsView } from "@/components/account/account-settings-view";

interface AccountRoutePageProps {
  tab: string[] | undefined;
  basePath: string;
}

export async function AccountRoutePage({ tab, basePath }: AccountRoutePageProps) {
  const [activeTab, ...rest] = tab ?? [];

  if (!activeTab) {
    redirect(`${basePath}/${DEFAULT_ACCOUNT_TAB}`);
  }

  if (!isAccountTab(activeTab) || rest.length > 0) {
    notFound();
  }

  return <AccountSettingsView activeTab={activeTab} basePath={basePath} />;
}
