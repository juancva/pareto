"use client";

import {
  SettingSwitch,
  SettingSwitchLoading,
} from "@/components/admin/settings-tabs/setting-switch";
import { LoadedContent } from "@/components/loaded-content";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { useAppSettings, type AppSetting } from "@repo/hooks";
import { useUpsertAppSetting } from "@/lib/hooks/use-app-settings";
import { parseBooleanSetting, WELCOME_EMAIL_KEY } from "@/lib/settings/flags";

export function NotificationsTabContent() {
  const query = useAppSettings();

  return (
    <Card>
      <CardHeader>
        <CardTitle>System notifications</CardTitle>
        <CardDescription>
          Control which notifications the system sends to users. Changes propagate to all admin
          sessions in real time.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <LoadedContent name="the notification settings" query={query}>
          {query.data ? (
            <WelcomeEmailToggle setting={query.data.find(({ key }) => key === WELCOME_EMAIL_KEY)} />
          ) : (
            <SettingSwitchLoading />
          )}
        </LoadedContent>
      </CardContent>
    </Card>
  );
}

function WelcomeEmailToggle({ setting }: { setting: AppSetting | undefined }) {
  const upsert = useUpsertAppSetting();

  const save = (value: boolean) =>
    upsert.mutate(
      { key: WELCOME_EMAIL_KEY, value, expectedUpdatedAt: setting?.updatedAt },
      {
        onError: (error) => {
          toast.error("Could not update welcome email", { description: errorText(error) });
        },
      },
    );

  return (
    <SettingSwitch
      id={WELCOME_EMAIL_KEY}
      label="Welcome email"
      description="Send a welcome email to new users after sign-up."
      checked={parseBooleanSetting(setting?.value)}
      disabled={upsert.isPending}
      onCheckedChange={save}
    />
  );
}
