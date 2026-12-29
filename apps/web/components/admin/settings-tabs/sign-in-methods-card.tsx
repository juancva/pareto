import { SettingSwitch } from "@/components/admin/settings-tabs/setting-switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AUTH_MAGIC_LINK_KEY } from "@/lib/settings/flags";

export function SignInMethodsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign-in methods</CardTitle>
        <CardDescription>
          Control which sign-in options the login page offers. Changes apply live to all open
          sessions.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <SettingSwitch
          settingKey={AUTH_MAGIC_LINK_KEY}
          loadedName="the sign-in methods"
          label="Magic link (passwordless)"
          description="Show the “Sign in without password” option on the login page. Links already sent keep working."
          texts={{
            on: "Magic-link option shown.",
            off: "Magic-link option hidden.",
            failed: "Could not update the magic-link option",
          }}
          askBeforeOff={{
            title: "Hide the magic-link option?",
            verb: "Hide",
            consequence:
              "The login page will no longer show the “Sign in without password” option. Links already sent keep working. You can show it again at any time.",
          }}
        />
      </CardContent>
    </Card>
  );
}
