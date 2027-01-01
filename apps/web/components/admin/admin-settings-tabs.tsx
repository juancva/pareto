"use client";

import { RouteTabs } from "@/components/route-tabs";
import { TabsContent } from "@/components/ui/tabs";
import { SignInMethodsCard } from "@/components/admin/settings-tabs/sign-in-methods-card";
import { LegalTabContent } from "@/components/admin/settings-tabs/legal-tab";
import { ADMIN_ROUTES, ADMIN_SETTINGS_TAB_LABELS, type AdminSettingsTab } from "@/lib/routes";

interface AdminSettingsTabsProps {
  activeTab: AdminSettingsTab;
}

export function AdminSettingsTabs({ activeTab }: AdminSettingsTabsProps) {
  return (
    <RouteTabs
      aria-label="Admin settings"
      labels={ADMIN_SETTINGS_TAB_LABELS}
      activeTab={activeTab}
      basePath={ADMIN_ROUTES.settings}
    >
      <TabsContent value="general" className="flex max-w-2xl flex-col gap-6">
        <SignInMethodsCard />
      </TabsContent>

      <LegalTabContent />
    </RouteTabs>
  );
}
