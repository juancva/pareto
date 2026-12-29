"use client";

import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { SettingSwitch } from "@/components/admin/settings-tabs/setting-switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import type { AppSetting } from "@repo/hooks";
import { useUpdateAppSetting } from "@/lib/hooks/use-app-settings";
import { parseBooleanSetting, WELCOME_EMAIL_KEY } from "@/lib/settings/flags";

export function NotificationsTabContent() {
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
        <LoadedSetting name="the notification settings" settingKey={WELCOME_EMAIL_KEY}>
          {(setting) => <WelcomeEmailToggle setting={setting} />}
        </LoadedSetting>
      </CardContent>
    </Card>
  );
}

function WelcomeEmailToggle({ setting }: { setting: AppSetting }) {
  const update = useUpdateAppSetting();

  const save = (value: boolean) =>
    update.mutate(
      { key: WELCOME_EMAIL_KEY, value, expectedUpdatedAt: setting.updatedAt },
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
      checked={parseBooleanSetting(setting.value)}
      disabled={update.isPending}
      onCheckedChange={save}
    />
  );
}
