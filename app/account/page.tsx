import type { Metadata } from "next";
import { Suspense } from "react";
import { requireActiveUser } from "@/lib/auth/guards";
import { ProfileForm } from "@/components/account/profile-form";
import { getAvatarSignedUrl } from "@/lib/storage/avatars-server";
import { PasswordForm } from "@/components/account/password-form";
import { EmailChangeForm } from "@/components/account/email-change-form";
import { SessionsList } from "@/components/account/sessions-list";
// DangerZone hidden until deactivate_my_account RPC is implemented (Phase 1D)
// import { DangerZone } from "@/components/account/danger-zone";
import { Separator } from "@/components/ui/separator";
import { AccountPageSkeleton } from "@/components/account/account-page-skeleton";

export const metadata: Metadata = { title: "Account" };

async function AccountContent() {
  const { profile } = await requireActiveUser();

  const avatarSignedUrl = profile.avatar_url ? await getAvatarSignedUrl(profile.avatar_url) : null;

  return (
    <>
      <section aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="mb-4 text-xl font-semibold">
          Profile
        </h2>
        <ProfileForm
          initialFirstName={profile.first_name ?? ""}
          initialLastName={profile.last_name ?? ""}
          avatarUrl={avatarSignedUrl}
          email={profile.email}
          userId={profile.id}
        />
      </section>

      <Separator />

      <section aria-labelledby="password-heading">
        <h2 id="password-heading" className="mb-4 text-xl font-semibold">
          Password
        </h2>
        <PasswordForm />
      </section>

      <Separator />

      <section aria-labelledby="email-heading">
        <h2 id="email-heading" className="mb-4 text-xl font-semibold">
          Email address
        </h2>
        <EmailChangeForm currentEmail={profile.email} />
      </section>

      <Separator />

      <section aria-labelledby="sessions-heading">
        <h2 id="sessions-heading" className="mb-4 text-xl font-semibold">
          Active sessions
        </h2>
        <SessionsList />
      </section>

      {/* DangerZone hidden until deactivate_my_account RPC is implemented (Phase 1D) */}
    </>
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
