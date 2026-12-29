import { requireActiveUser } from "@/lib/auth/guards";
import { AccountTabs } from "@/components/account/account-tabs";
import { CookiePreferencesButton } from "@/components/cookie-preferences-button";
import { PageShell } from "@/components/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@repo/utils";
import type { AccountTab } from "@/lib/routes";

interface AccountSettingsViewProps {
  activeTab: AccountTab;
  basePath: string;
}

export async function AccountSettingsView({ activeTab, basePath }: AccountSettingsViewProps) {
  await requireActiveUser();

  return (
    <PageShell title="Account" description="Manage your profile, security, and account settings.">
      <AccountTabs activeTab={activeTab} basePath={basePath} />
      <CookiePreferencesButton
        className={cn(buttonVariants({ variant: "link" }), "min-h-11 self-start px-0")}
      />
    </PageShell>
  );
}
