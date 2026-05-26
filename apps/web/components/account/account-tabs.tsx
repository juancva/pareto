"use client";

import { useCallback, useRef, useState } from "react";
import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/account/profile-form";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { AppearanceSettings } from "@/components/account/appearance-settings";
import { useHorizontalOverflow } from "@/hooks/use-horizontal-overflow";

const ACCOUNT_TABS = ["profile", "security", "appearance"] as const;

type SecurityDialog = "password" | "email" | null;

interface AccountTabsProps {
  email: string;
}

export function AccountTabs({ email }: AccountTabsProps) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(ACCOUNT_TABS).withDefault("profile").withOptions({ history: "replace" }),
  );
  const [openDialog, setOpenDialog] = useState<SecurityDialog>(null);

  const handleTabChange = useCallback(
    (value: string) => {
      if ((ACCOUNT_TABS as readonly string[]).includes(value)) {
        void setTab(value as (typeof ACCOUNT_TABS)[number]);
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
          aria-label="Account settings"
        >
          <TabsTrigger className="flex-none" value="profile">
            Profile
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="security">
            Security
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="appearance">
            Appearance
          </TabsTrigger>
        </TabsList>
        {hasOverflow && (
          <div
            aria-hidden="true"
            className="from-background pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l to-transparent"
          />
        )}
      </div>

      <TabsContent value="profile" className="flex flex-col gap-6">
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenDialog("password")}
                aria-haspopup="dialog"
                data-testid="change-password-trigger"
              >
                Change
              </Button>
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpenDialog("email")}
                aria-haspopup="dialog"
                data-testid="change-email-trigger"
              >
                Change
              </Button>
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
      </TabsContent>

      <TabsContent value="appearance" className="flex flex-col gap-6">
        <AppearanceSettings />
      </TabsContent>
    </Tabs>
  );
}
