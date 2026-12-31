"use client";

import { useState, type ReactNode } from "react";
import { errorText } from "@repo/db/errors";
import { isConflict } from "@repo/hooks";
import type { SettingRow } from "@/components/admin/settings-tabs/loaded-setting";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { useUpdateAppSetting } from "@/lib/hooks/use-app-settings";
import { parseBooleanSetting } from "@/lib/settings/flags";
import type { AppSettingUpdate } from "@/lib/settings/server-actions";

type ToggledSetting = SettingRow<AppSettingUpdate["key"]>;

interface SettingToggleProps {
  setting: ToggledSetting;
  texts: { on: string; off: string; failed: string };
  askBeforeOff?: { title: string; verb: string; consequence: ReactNode };
  "aria-label"?: string;
}

export function SettingToggle({
  setting,
  texts,
  askBeforeOff,
  "aria-label": ariaLabel,
}: SettingToggleProps) {
  const update = useUpdateAppSetting();
  const [asked, setAsked] = useState<ToggledSetting | null>(null);
  const isShowingReplacedValue =
    update.isSuccess && update.variables.expectedUpdatedAt === setting.updatedAt;
  const isBusy = update.isPending || isShowingReplacedValue;

  const save = ({ key, updatedAt }: ToggledSetting, value: boolean) =>
    update.mutate(
      { key, value, expectedUpdatedAt: updatedAt },
      {
        onSuccess: () => {
          toast.success(value ? texts.on : texts.off);
          setAsked(null);
        },
        onError: (error) => {
          if (asked && !isConflict(error)) return;
          toast.error(texts.failed, { description: errorText(error) });
          setAsked(null);
        },
      },
    );

  const change = (value: boolean) => {
    if (isBusy) return;
    if (value || !askBeforeOff) return save(setting, value);
    update.reset();
    setAsked(setting);
  };

  return (
    <>
      <Switch
        id={setting.key}
        aria-label={ariaLabel}
        checked={parseBooleanSetting(setting.value)}
        aria-disabled={isBusy}
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        onCheckedChange={change}
      />
      {askBeforeOff && asked && (
        <ConfirmDialog
          title={askBeforeOff.title}
          verb={askBeforeOff.verb}
          variant="default"
          change={update}
          onConfirm={() => save(asked, false)}
          onClose={() => setAsked(null)}
        >
          {askBeforeOff.consequence}
        </ConfirmDialog>
      )}
    </>
  );
}
