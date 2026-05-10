import { Suspense } from "react";
import { requireActiveUser } from "@/lib/auth/guards";
import { getAvatarSignedUrl } from "@/lib/storage/avatars-server";
import { AccountPageSkeleton } from "@/components/account/account-page-skeleton";
import { AccountTabs } from "@/components/account/account-tabs";
import { AccountRealtimeWatcher } from "@/components/account/account-realtime-watcher";
import { PageShell } from "@/components/page-shell";

async function AccountContent() {
  const { profile } = await requireActiveUser();

  const avatarSignedUrl = profile.avatar_url ? await getAvatarSignedUrl(profile.avatar_url) : null;

  return (
    <>
      <AccountRealtimeWatcher userId={profile.id} />
      <AccountTabs
        initialFirstName={profile.first_name ?? ""}
        initialLastName={profile.last_name ?? ""}
        avatarUrl={avatarSignedUrl}
        email={profile.email}
        userId={profile.id}
      />
    </>
  );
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
