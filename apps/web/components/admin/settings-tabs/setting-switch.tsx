"use client";

import type { ReactNode } from "react";
import { SettingToggle, type SettingToggleProps } from "@/components/admin/setting-toggle";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { Label } from "@/components/ui/label";

interface SettingSwitchProps extends Pick<
  SettingToggleProps,
  "settingKey" | "texts" | "askBeforeOff"
> {
  loadedName: string;
  label: string;
  description: ReactNode;
}

export function SettingSwitch({
  settingKey,
  loadedName,
  label,
  description,
  ...toggle
}: SettingSwitchProps) {
  return (
    <LoadedSetting name={loadedName} settingKey={settingKey}>
      {(setting) => (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <Label htmlFor={settingKey}>{label}</Label>
            <p className="text-muted-foreground text-sm">{description}</p>
          </div>
          <SettingToggle settingKey={settingKey} setting={setting} {...toggle} />
        </div>
      )}
    </LoadedSetting>
  );
}
