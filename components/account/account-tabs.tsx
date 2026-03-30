"use client";

import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const ACCOUNT_TABS = ["profile", "security", "notifications"] as const;

interface AccountTabsProps {
  initialFirstName: string;
  initialLastName: string;
  avatarUrl: string | null;
  email: string;
  userId: string;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- props wired in tasks 11B-11D
export function AccountTabs(_props: AccountTabsProps) {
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

      <TabsContent value="profile">
        {/* ProfileForm will be wired in task 11B */}
        <div className="py-6" />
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
