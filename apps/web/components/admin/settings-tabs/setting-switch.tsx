"use client";

import { useState, type ReactNode } from "react";
import { errorText } from "@repo/db/errors";
import type { AppSetting } from "@repo/hooks";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { useUpdateAppSetting } from "@/lib/hooks/use-app-settings";
import { parseBooleanSetting, type APP_NAME_KEY } from "@/lib/settings/flags";
import type { AppSettingUpdate } from "@/lib/settings/server-actions";

interface SettingSwitchProps {
  settingKey: Exclude<AppSettingUpdate["key"], typeof APP_NAME_KEY>;
  loadedName: string;
  label: string;
  description: ReactNode;
  texts: { on: string; off: string; failed: string };
  askBeforeOff?: { title: string; verb: string; consequence: ReactNode };
}

export function SettingSwitch({
  settingKey,
  loadedName,
  label,
  description,
  texts,
  askBeforeOff,
}: SettingSwitchProps) {
  const update = useUpdateAppSetting();
  const [isAsking, setIsAsking] = useState(false);

  const save = ({ updatedAt }: AppSetting, value: boolean) =>
    update.mutate(
      { key: settingKey, value, expectedUpdatedAt: updatedAt },
      {
        onSuccess: () => {
          toast.success(value ? texts.on : texts.off);
          setIsAsking(false);
        },
        onError: (error) => {
          if (!isAsking) toast.error(texts.failed, { description: errorText(error) });
        },
      },
    );

  const change = (setting: AppSetting, value: boolean) => {
    if (value || !askBeforeOff) return save(setting, value);
    update.reset();
    setIsAsking(true);
  };

  return (
    <LoadedSetting name={loadedName} settingKey={settingKey}>
      {(setting) => (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <Label htmlFor={settingKey}>{label}</Label>
            <p className="text-muted-foreground text-sm">{description}</p>
          </div>
          <Switch
            className="shrink-0"
            id={settingKey}
            checked={parseBooleanSetting(setting.value)}
            disabled={update.isPending}
            onCheckedChange={(value) => change(setting, value)}
          />
          {askBeforeOff && isAsking && (
            <ConfirmDialog
              title={askBeforeOff.title}
              verb={askBeforeOff.verb}
              variant="default"
              change={update}
              onConfirm={() => save(setting, false)}
              onClose={() => setIsAsking(false)}
            >
              {askBeforeOff.consequence}
            </ConfirmDialog>
          )}
        </div>
      )}
    </LoadedSetting>
  );
}
