"use client";

import { RouteTabs } from "@/components/route-tabs";
import { TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/account/profile-form";
import { SecuritySettings } from "@/components/account/security-settings";
import { AppearanceSettings } from "@/components/account/appearance-settings";
import { ACCOUNT_TAB_LABELS, type AccountTab } from "@/lib/routes";

interface AccountTabsProps {
  email: string;
  activeTab: AccountTab;
  basePath: string;
}

export function AccountTabs({ email, activeTab, basePath }: AccountTabsProps) {
  return (
    <RouteTabs
      aria-label="Account settings"
      labels={ACCOUNT_TAB_LABELS}
      activeTab={activeTab}
      basePath={basePath}
    >
      <TabsContent value="profile" className="flex max-w-2xl flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Personal information</CardTitle>
            <CardDescription>Update your name and profile photo.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="security" className="flex max-w-2xl flex-col gap-6">
        <SecuritySettings email={email} />
      </TabsContent>

      <TabsContent value="appearance" className="flex max-w-2xl flex-col gap-6">
        <AppearanceSettings />
      </TabsContent>
    </RouteTabs>
  );
}
