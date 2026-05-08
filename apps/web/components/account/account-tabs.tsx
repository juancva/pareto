"use client";

import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/account/profile-form";
import { PasswordForm } from "@/components/account/password-form";
import { EmailChangeForm } from "@/components/account/email-change-form";

const ACCOUNT_TABS = ["profile", "security"] as const;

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
      </TabsContent>
    </Tabs>
  );
}
