"use client";

import { useRef } from "react";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/account/profile-form";
import { SecuritySettings } from "@/components/account/security-settings";
import { AppearanceSettings } from "@/components/account/appearance-settings";
import { useHorizontalOverflow } from "@/hooks/use-horizontal-overflow";
import { ACCOUNT_TABS, ACCOUNT_TAB_LABELS, type AccountTab } from "@/lib/routes";

interface AccountTabsProps {
  email: string;
  activeTab: AccountTab;
  basePath: string;
}

export function AccountTabs({ email, activeTab, basePath }: AccountTabsProps) {
  const tabsListRef = useRef<HTMLDivElement>(null);
  const hasOverflow = useHorizontalOverflow(tabsListRef, true);

  return (
    <Tabs value={activeTab} activationMode="manual" className="w-full min-w-0 gap-6">
      <div className="relative">
        <TabsList
          ref={tabsListRef}
          className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden"
          aria-label="Account settings"
        >
          {ACCOUNT_TABS.map((tab) => (
            <TabsTrigger key={tab} className="flex-none" value={tab} asChild>
              <Link href={`${basePath}/${tab}`} prefetch>
                {ACCOUNT_TAB_LABELS[tab]}
              </Link>
            </TabsTrigger>
          ))}
        </TabsList>
        {hasOverflow && (
          <div
            aria-hidden="true"
            className="from-background pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l to-transparent"
          />
        )}
      </div>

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
    </Tabs>
  );
}
