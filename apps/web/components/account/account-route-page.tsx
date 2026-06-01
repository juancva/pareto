import { notFound, redirect } from "next/navigation";
import { DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";
import { AccountSettingsView } from "@/components/account/account-settings-view";

interface AccountRoutePageProps {
  tab: string[] | undefined;
  basePath: string;
}

/**
 * Shared page body for all account route group twins (admin, portal, standalone).
 * Each twin keeps its own `generateMetadata` and default export for Next.js static
 * analysis and per-area metadata descriptions; only the redirect/notFound/render
 * logic is extracted here.
 *
 * Auth gates live in the parent layouts — this component does NOT repeat them.
 */
export async function AccountRoutePage({ tab, basePath }: AccountRoutePageProps) {
  const activeTab = tab?.[0];

  if (!activeTab) {
    redirect(`${basePath}/${DEFAULT_ACCOUNT_TAB}`);
  }

  if (!isAccountTab(activeTab)) {
    notFound();
  }

  return <AccountSettingsView activeTab={activeTab} basePath={basePath} />;
}
