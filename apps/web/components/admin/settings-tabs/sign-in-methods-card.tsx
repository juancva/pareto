"use client";

import { useState } from "react";
import {
  SettingSwitch,
  SettingSwitchLoading,
} from "@/components/admin/settings-tabs/setting-switch";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadedContent } from "@/components/loaded-content";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { useAppSettings } from "@repo/hooks";
import { useUpsertAppSetting } from "@/lib/hooks/use-app-settings";
import { AUTH_MAGIC_LINK_KEY, parseBooleanSetting } from "@/lib/settings/flags";

function useMagicLinkSetting() {
  const query = useAppSettings();
  const upsert = useUpsertAppSetting();

  const setting = query.data?.find(({ key }) => key === AUTH_MAGIC_LINK_KEY);
  const enabled = parseBooleanSetting(setting?.value);

  const setFlag = (value: boolean, onSaved?: () => void) => {
    upsert.mutate(
      {
        key: AUTH_MAGIC_LINK_KEY,
        value,
        expectedUpdatedAt: setting?.updatedAt,
      },
      {
        onSuccess: () => {
          toast.success(value ? "Magic-link option shown." : "Magic-link option hidden.");
          onSaved?.();
        },
        onError: (error) => {
          if (!value) return;
          toast.error("Could not update the magic-link option", { description: errorText(error) });
        },
      },
    );
  };

  return {
    query,
    enabled,
    isSaving: upsert.isPending,
    saveError: upsert.error,
    forgetSaveError: upsert.reset,
    setFlag,
  };
}

export function SignInMethodsCard() {
  const { query, enabled, isSaving, saveError, forgetSaveError, setFlag } = useMagicLinkSetting();
  const [confirmingHide, setConfirmingHide] = useState(false);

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
        <LoadedContent name="the sign-in methods" query={query}>
          {query.data ? (
            <SettingSwitch
              id={AUTH_MAGIC_LINK_KEY}
              label="Magic link (passwordless)"
              description={
                <>
                  Show the &ldquo;Sign in without password&rdquo; option on the login page. Links
                  already sent keep working.
                </>
              }
              checked={enabled}
              disabled={isSaving}
              onCheckedChange={(value) => {
                if (value) {
                  setFlag(true);
                } else {
                  forgetSaveError();
                  setConfirmingHide(true);
                }
              }}
            />
          ) : (
            <SettingSwitchLoading />
          )}
        </LoadedContent>

        {confirmingHide && (
          <ConfirmDialog
            title="Hide the magic-link option?"
            verb="Hide"
            variant="default"
            change={{ isPending: isSaving, error: saveError }}
            onConfirm={() => setFlag(false, () => setConfirmingHide(false))}
            onClose={() => setConfirmingHide(false)}
          >
            The login page will no longer show the &ldquo;Sign in without password&rdquo; option.
            Links already sent keep working. You can show it again at any time.
          </ConfirmDialog>
        )}
      </CardContent>
    </Card>
  );
}
