import { Suspense } from "react";
import { requireActiveUser } from "@/lib/auth/guards";
import { AccountPageSkeleton } from "@/components/account/account-page-skeleton";
import { AccountTabs } from "@/components/account/account-tabs";
import { PageShell } from "@/components/page-shell";

async function AccountContent() {
  const { profile } = await requireActiveUser();

  return <AccountTabs email={profile.email} />;
}

export async function AccountSettingsView() {
  return (
    <PageShell
      title="Account"
      description="Manage your profile, security, and account settings."
      maxWidth="2xl"
    >
      <Suspense fallback={<AccountPageSkeleton />}>
        <AccountContent />
      </Suspense>
    </PageShell>
  );
}
