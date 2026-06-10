"use client";

import { useCallback, useRef } from "react";
import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useHorizontalOverflow } from "@/hooks/use-horizontal-overflow";
import { GeneralTabContent } from "@/components/admin/settings-tabs/general-tab";
import { SignInMethodsCard } from "@/components/admin/settings-tabs/sign-in-methods-card";
import { NotificationsTabContent } from "@/components/admin/settings-tabs/notifications-tab";
import { LegalTabContent } from "@/components/admin/settings-tabs/legal-tab";

const ADMIN_SETTINGS_TABS = ["general", "notifications", "legal"] as const;

interface AdminSettingsTabsProps {
  initialAppName: string;
}

export function AdminSettingsTabs({ initialAppName }: AdminSettingsTabsProps) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(ADMIN_SETTINGS_TABS)
      .withDefault("general")
      .withOptions({ history: "replace" }),
  );

  const handleTabChange = useCallback(
    (value: string) => {
      if ((ADMIN_SETTINGS_TABS as readonly string[]).includes(value)) {
        void setTab(value as (typeof ADMIN_SETTINGS_TABS)[number]);
      }
    },
    [setTab],
  );

  const tabsListRef = useRef<HTMLDivElement>(null);
  const hasOverflow = useHorizontalOverflow(tabsListRef, true);

  return (
    <Tabs className="w-full min-w-0 gap-6" value={tab} onValueChange={handleTabChange}>
      <div className="relative">
        <TabsList
          ref={tabsListRef}
          className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden"
          aria-label="Admin settings"
        >
          <TabsTrigger className="flex-none" value="general">
            General
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="notifications">
            Notifications
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="legal">
            Legal
          </TabsTrigger>
        </TabsList>
        {hasOverflow && (
          <div
            aria-hidden="true"
            className="from-background pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l to-transparent"
          />
        )}
      </div>

      <TabsContent value="general" className="flex max-w-2xl flex-col gap-6">
        <GeneralTabContent initialAppName={initialAppName} />
        <SignInMethodsCard />
      </TabsContent>

      <TabsContent value="notifications" className="flex max-w-3xl flex-col gap-6">
        <NotificationsTabContent />
      </TabsContent>

      <LegalTabContent />
    </Tabs>
  );
}
