import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ACCOUNT_TAB_LABELS, DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";
import { requireActiveUser } from "@/lib/auth/guards";
import { AccountTabs } from "@/components/account/account-tabs";
import { CookiePreferencesButton } from "@/components/cookie-preferences-button";
import { PageShell } from "@/components/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@repo/utils";

export interface AccountPageProps {
  params: Promise<{ tab?: string[] }>;
}

export async function accountMetadata({ params }: AccountPageProps): Promise<Metadata> {
  const tab = (await params).tab?.[0] ?? "";
  return {
    title: `Account – ${ACCOUNT_TAB_LABELS[isAccountTab(tab) ? tab : DEFAULT_ACCOUNT_TAB]}`,
    description:
      "Manage your account: update your profile, security settings, and appearance preferences.",
  };
}

export async function AccountRoutePage({
  params,
  basePath,
}: AccountPageProps & { basePath: string }) {
  const [activeTab, ...rest] = (await params).tab ?? [];

  if (!activeTab) {
    redirect(`${basePath}/${DEFAULT_ACCOUNT_TAB}`);
  }

  if (!isAccountTab(activeTab) || rest.length > 0) {
    notFound();
  }

  await requireActiveUser();

  return (
    <PageShell title="Account" description="Manage your profile, security, and account settings.">
      <AccountTabs activeTab={activeTab} basePath={basePath} />
      <CookiePreferencesButton
        className={cn(buttonVariants({ variant: "link" }), "self-start px-0")}
      />
    </PageShell>
  );
}
