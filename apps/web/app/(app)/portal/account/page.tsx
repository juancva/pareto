import type { Metadata } from "next";
import { Suspense } from "react";
import { requireActiveUser } from "@/lib/auth/guards";
import { getAvatarSignedUrl } from "@/lib/storage/avatars-server";
import { AccountPageSkeleton } from "@/components/account/account-page-skeleton";
import { AccountTabs } from "@/components/account/account-tabs";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = { title: "Account" };

async function AccountContent() {
  const { profile } = await requireActiveUser();

  const avatarSignedUrl = profile.avatar_url ? await getAvatarSignedUrl(profile.avatar_url) : null;

  return (
    <AccountTabs
      initialFirstName={profile.first_name ?? ""}
      initialLastName={profile.last_name ?? ""}
      avatarUrl={avatarSignedUrl}
      email={profile.email}
      userId={profile.id}
    />
  );
}

export default function AccountPage() {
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
