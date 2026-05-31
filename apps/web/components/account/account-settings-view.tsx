import { Suspense } from "react";
import { requireActiveUser } from "@/lib/auth/guards";
import { AccountPageSkeleton } from "@/components/account/account-page-skeleton";
import { AccountTabs } from "@/components/account/account-tabs";
import { PageShell } from "@/components/page-shell";
import type { AccountTab } from "@/lib/routes";

interface AccountSettingsViewProps {
  activeTab: AccountTab;
  basePath: string;
}

async function AccountContent({ activeTab, basePath }: AccountSettingsViewProps) {
  const { profile } = await requireActiveUser();

  return <AccountTabs email={profile.email} activeTab={activeTab} basePath={basePath} />;
}

export async function AccountSettingsView({ activeTab, basePath }: AccountSettingsViewProps) {
  return (
    <PageShell
      title="Account"
      description="Manage your profile, security, and account settings."
      maxWidth="2xl"
    >
      <Suspense fallback={<AccountPageSkeleton />}>
        <AccountContent activeTab={activeTab} basePath={basePath} />
      </Suspense>
    </PageShell>
  );
}
