import type { Metadata } from "next";
import { Suspense } from "react";
import { requireActiveUser } from "@/lib/auth/guards";
import { getAvatarSignedUrl } from "@/lib/storage/avatars-server";
import { Separator } from "@/components/ui/separator";
import { AccountPageSkeleton } from "@/components/account/account-page-skeleton";
import { AccountTabs } from "@/components/account/account-tabs";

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
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Account</h1>
        <p className="text-muted-foreground mt-1">
          Manage your profile, security, and account settings.
        </p>
      </div>

      <Separator />

      <Suspense fallback={<AccountPageSkeleton />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}
