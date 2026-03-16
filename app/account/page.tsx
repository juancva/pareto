import { requireAuth } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "@/components/account/profile-form";
import { PasswordForm } from "@/components/account/password-form";
import { EmailChangeForm } from "@/components/account/email-change-form";
import { SessionsList } from "@/components/account/sessions-list";
import { DangerZone } from "@/components/account/danger-zone";
import { Separator } from "@/components/ui/separator";
import type { UserProfile } from "@/lib/auth/types";

export default async function AccountPage() {
  const claims = await requireAuth();

  const supabase = await createClient();
  const { data: profileRaw } = await supabase.rpc("get_my_profile");
  const profile = profileRaw as UserProfile | null;

  return (
    <div className="flex-1 w-full max-w-2xl mx-auto flex flex-col gap-8 py-8 px-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Account</h1>
        <p className="text-muted-foreground mt-1">
          Manage your profile, security, and account settings.
        </p>
      </div>

      <Separator />

      <section aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="text-xl font-semibold mb-4">
          Profile
        </h2>
        <ProfileForm
          initialFirstName={profile?.first_name ?? ""}
          initialLastName={profile?.last_name ?? ""}
          avatarUrl={profile?.avatar_url ?? null}
          email={claims.email as string | undefined}
          userId={claims.sub as string}
        />
      </section>

      <Separator />

      <section aria-labelledby="password-heading">
        <h2 id="password-heading" className="text-xl font-semibold mb-4">
          Password
        </h2>
        <PasswordForm />
      </section>

      <Separator />

      <section aria-labelledby="email-heading">
        <h2 id="email-heading" className="text-xl font-semibold mb-4">
          Email address
        </h2>
        <EmailChangeForm currentEmail={claims.email as string | undefined} />
      </section>

      <Separator />

      <section aria-labelledby="sessions-heading">
        <h2 id="sessions-heading" className="text-xl font-semibold mb-4">
          Active sessions
        </h2>
        <SessionsList />
      </section>

      <Separator />

      <section aria-labelledby="danger-heading">
        <h2 id="danger-heading" className="text-xl font-semibold mb-4 text-destructive">
          Danger zone
        </h2>
        <DangerZone />
      </section>
    </div>
  );
}
