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
import { FilesTab } from "@/components/account/files-tab";
import { Separator } from "@/components/ui/separator";

const ACCOUNT_TABS = ["profile", "security", "notifications", "files"] as const;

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
        <TabsTrigger className="flex-none" value="files">
          Files
        </TabsTrigger>
      </TabsList>

      <TabsContent value="profile" className="flex flex-col gap-8">
        <section aria-labelledby="profile-heading">
          <h3 id="profile-heading" className="mb-4 text-lg font-semibold">
            Personal information
          </h3>
          <ProfileForm
            initialFirstName={initialFirstName}
            initialLastName={initialLastName}
            avatarUrl={avatarUrl}
            email={email}
            userId={userId}
          />
        </section>

        <Separator />

        <Card>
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

      <TabsContent value="security" className="flex flex-col gap-8">
        <section aria-labelledby="password-heading">
          <h3 id="password-heading" className="mb-4 text-lg font-semibold">
            Password
          </h3>
          <PasswordForm />
        </section>

        <Separator />

        <section aria-labelledby="email-heading">
          <h3 id="email-heading" className="mb-4 text-lg font-semibold">
            Email address
          </h3>
          <EmailChangeForm currentEmail={email} />
        </section>

        <Separator />

        <section aria-labelledby="sessions-heading">
          <h3 id="sessions-heading" className="mb-4 text-lg font-semibold">
            Session management
          </h3>
          <SessionsList />
        </section>
      </TabsContent>

      <TabsContent value="notifications">
        <NotificationsTab />
      </TabsContent>

      <TabsContent value="files">
        <FilesTab />
      </TabsContent>
    </Tabs>
  );
}
