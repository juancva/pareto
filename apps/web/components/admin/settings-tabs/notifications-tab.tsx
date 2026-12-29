import { SettingSwitch } from "@/components/admin/settings-tabs/setting-switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { WELCOME_EMAIL_KEY } from "@/lib/settings/flags";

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
        <SettingSwitch
          settingKey={WELCOME_EMAIL_KEY}
          loadedName="the notification settings"
          label="Welcome email"
          description="Send a welcome email to new users after sign-up."
          texts={{
            on: "Welcome email turned on.",
            off: "Welcome email turned off.",
            failed: "Could not update welcome email",
          }}
        />
      </CardContent>
    </Card>
  );
}
