"use client";

import { useState } from "react";
import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/account/profile-form";
import { DangerZone } from "@/components/account/danger-zone";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { SessionsList } from "@/components/account/sessions-list";
import { NotificationsTab } from "@/components/account/notifications-tab";

const ACCOUNT_TABS = ["profile", "security", "notifications"] as const;

type SecurityDialog = "password" | "email" | null;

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
  const [openDialog, setOpenDialog] = useState<SecurityDialog>(null);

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
      <div className="border-border/40 border-b pb-6">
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
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <CardTitle>Password</CardTitle>
                <CardDescription>
                  Update your password. We recommend a strong, unique password.
                </CardDescription>
              </div>
              <ChangePasswordDialog
                email={email}
                open={openDialog === "password"}
                onOpenChange={(next) => setOpenDialog(next ? "password" : null)}
              />
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <CardTitle>Email address</CardTitle>
                <CardDescription>Change the email associated with your account.</CardDescription>
              </div>
              <ChangeEmailDialog
                currentEmail={email}
                open={openDialog === "email"}
                onOpenChange={(next) => setOpenDialog(next ? "email" : null)}
              />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">
              Current address: <span className="text-foreground font-medium">{email}</span>
            </p>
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
