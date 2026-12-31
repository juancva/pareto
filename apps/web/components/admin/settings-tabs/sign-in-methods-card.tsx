"use client";

import { SettingToggle } from "@/components/admin/setting-toggle";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { AUTH_MAGIC_LINK_KEY } from "@/lib/settings/flags";

export function SignInMethodsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Login methods</CardTitle>
        <CardDescription>
          Control which login options the login page offers. Changes apply live to all open
          sessions.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <LoadedSetting name="the login methods" settingKey={AUTH_MAGIC_LINK_KEY}>
          {(setting) => (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <Label htmlFor={setting.key}>Magic link (passwordless)</Label>
                <p className="text-muted-foreground text-sm">
                  Show the “Log in without a password” option on the login page. Links already sent
                  keep working.
                </p>
              </div>
              <SettingToggle
                setting={setting}
                texts={{
                  on: "Magic-link option shown.",
                  off: "Magic-link option hidden.",
                  failed: "Could not update the magic-link option",
                }}
                askBeforeOff={{
                  title: "Hide the magic-link option?",
                  verb: "Hide",
                  consequence:
                    "The login page will no longer show the “Log in without a password” option. Links already sent keep working. You can show it again at any time.",
                }}
              />
            </div>
          )}
        </LoadedSetting>
      </CardContent>
    </Card>
  );
}
