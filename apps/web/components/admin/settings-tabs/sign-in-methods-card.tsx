"use client";

import { useState } from "react";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { SettingSwitch } from "@/components/admin/settings-tabs/setting-switch";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import type { AppSetting } from "@repo/hooks";
import { useUpdateAppSetting } from "@/lib/hooks/use-app-settings";
import { AUTH_MAGIC_LINK_KEY, parseBooleanSetting } from "@/lib/settings/flags";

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
        <LoadedSetting name="the sign-in methods" settingKey={AUTH_MAGIC_LINK_KEY}>
          {(setting) => <MagicLinkToggle setting={setting} />}
        </LoadedSetting>
      </CardContent>
    </Card>
  );
}

function MagicLinkToggle({ setting }: { setting: AppSetting }) {
  const update = useUpdateAppSetting();
  const [confirmingHide, setConfirmingHide] = useState(false);

  const save = (value: boolean) =>
    update.mutate(
      { key: AUTH_MAGIC_LINK_KEY, value, expectedUpdatedAt: setting.updatedAt },
      {
        onSuccess: () => {
          toast.success(value ? "Magic-link option shown." : "Magic-link option hidden.");
          setConfirmingHide(false);
        },
        onError: (error) => {
          if (!value) return;
          toast.error("Could not update the magic-link option", { description: errorText(error) });
        },
      },
    );

  const askBeforeHiding = () => {
    update.reset();
    setConfirmingHide(true);
  };

  return (
    <>
      <SettingSwitch
        id={AUTH_MAGIC_LINK_KEY}
        label="Magic link (passwordless)"
        description={
          <>
            Show the &ldquo;Sign in without password&rdquo; option on the login page. Links already
            sent keep working.
          </>
        }
        checked={parseBooleanSetting(setting.value)}
        disabled={update.isPending}
        onCheckedChange={(value) => (value ? save(true) : askBeforeHiding())}
      />
      {confirmingHide && (
        <ConfirmDialog
          title="Hide the magic-link option?"
          verb="Hide"
          variant="default"
          change={update}
          onConfirm={() => save(false)}
          onClose={() => setConfirmingHide(false)}
        >
          The login page will no longer show the &ldquo;Sign in without password&rdquo; option.
          Links already sent keep working. You can show it again at any time.
        </ConfirmDialog>
      )}
    </>
  );
}
