"use client";

import { RouteTabs } from "@/components/route-tabs";
import { TabsContent } from "@/components/ui/tabs";
import { GeneralTabContent } from "@/components/admin/settings-tabs/general-tab";
import { SignInMethodsCard } from "@/components/admin/settings-tabs/sign-in-methods-card";
import { NotificationsTabContent } from "@/components/admin/settings-tabs/notifications-tab";
import { LegalTabContent } from "@/components/admin/settings-tabs/legal-tab";
import { ADMIN_ROUTES, ADMIN_SETTINGS_TAB_LABELS, type AdminSettingsTab } from "@/lib/routes";

interface AdminSettingsTabsProps {
  activeTab: AdminSettingsTab;
  initialAppName: string;
}

export function AdminSettingsTabs({ activeTab, initialAppName }: AdminSettingsTabsProps) {
  return (
    <RouteTabs
      aria-label="Admin settings"
      labels={ADMIN_SETTINGS_TAB_LABELS}
      activeTab={activeTab}
      basePath={ADMIN_ROUTES.settings}
    >
      <TabsContent value="general" className="flex max-w-2xl flex-col gap-6">
        <GeneralTabContent initialAppName={initialAppName} />
        <SignInMethodsCard />
      </TabsContent>

      <TabsContent value="notifications" className="flex max-w-3xl flex-col gap-6">
        <NotificationsTabContent />
      </TabsContent>

      <LegalTabContent />
    </RouteTabs>
  );
}
