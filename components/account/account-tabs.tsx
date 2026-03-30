"use client";

import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/account/profile-form";
import { DangerZone } from "@/components/account/danger-zone";

const ACCOUNT_TABS = ["profile", "security", "notifications"] as const;

interface AccountTabsProps {
  initialFirstName: string;
  initialLastName: string;
  avatarUrl: string | null;
  email: string;
  userId: string;
}

export function AccountTabs({
  initialFirstName,
  initialLastName,
  avatarUrl,
  email,
  userId,
}: AccountTabsProps) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(ACCOUNT_TABS).withDefault("profile").withOptions({ history: "replace" }),
  );

  return (
    <Tabs value={tab} onValueChange={(value) => void setTab(value as typeof tab)}>
      <TabsList aria-label="Account settings">
        <TabsTrigger value="profile">Profile</TabsTrigger>
        <TabsTrigger value="security">Security</TabsTrigger>
        <TabsTrigger value="notifications">Notifications</TabsTrigger>
      </TabsList>

      <TabsContent value="profile" className="space-y-6">
        <ProfileForm
          initialFirstName={initialFirstName}
          initialLastName={initialLastName}
          avatarUrl={avatarUrl}
          email={email}
          userId={userId}
        />

        <Card className="border-destructive">
          <CardHeader>
            <CardTitle>Danger zone</CardTitle>
            <CardDescription>
              These actions are irreversible. Please proceed with caution.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DangerZone />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="security">
        {/* PasswordForm, EmailChangeForm, SessionsList will be wired in task 11C */}
        <div className="py-6" />
      </TabsContent>

      <TabsContent value="notifications">
        {/* Notification preferences will be wired in task 11D */}
        <div className="py-6" />
      </TabsContent>
    </Tabs>
  );
}
