"use client";

import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/account/profile-form";
import { DangerZone } from "@/components/account/danger-zone";
import { PasswordForm } from "@/components/account/password-form";
import { EmailChangeForm } from "@/components/account/email-change-form";
import { SessionsList } from "@/components/account/sessions-list";
import { NotificationsTab } from "@/components/account/notifications-tab";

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
    <Tabs
      className="gap-6"
      value={tab}
      onValueChange={(value) => {
        if ((ACCOUNT_TABS as readonly string[]).includes(value)) {
          void setTab(value as (typeof ACCOUNT_TABS)[number]);
        }
      }}
    >
      {/* Sticky tab bar: stays visible while scrolling tab content */}
      <div className="border-border/40 bg-background sticky top-0 z-10 border-b pb-4">
        <TabsList
          className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden"
          aria-label="Account settings"
        >
          <TabsTrigger className="flex-none" value="profile">
            Profile
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="security">
            Security
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="notifications">
            Notifications
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="profile" className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Personal information</CardTitle>
            <CardDescription>Update your name and profile photo.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm
              initialFirstName={initialFirstName}
              initialLastName={initialLastName}
              avatarUrl={avatarUrl}
              email={email}
              userId={userId}
            />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="security" className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Password</CardTitle>
            <CardDescription>Update your password.</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Email address</CardTitle>
            <CardDescription>Change the email associated with your account.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmailChangeForm currentEmail={email} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Session management</CardTitle>
            <CardDescription>Manage your active sessions across devices.</CardDescription>
          </CardHeader>
          <CardContent>
            <SessionsList />
          </CardContent>
        </Card>

        <Card className="border-destructive">
          <CardHeader>
            <CardTitle>Danger zone</CardTitle>
            <CardDescription>
              Deactivating your account will block sign-in. Your data is kept and can be restored by
              contacting support.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DangerZone />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="notifications">
        <Card>
          <CardHeader>
            <CardTitle>Notification preferences</CardTitle>
            <CardDescription>
              Manage how you receive notifications across different areas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <NotificationsTab />
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
