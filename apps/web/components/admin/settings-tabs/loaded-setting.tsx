"use client";

import type { ReactNode } from "react";
import { useAppSettings, type AppSetting } from "@repo/hooks";
import { ErrorState } from "@/components/error-state";
import { LateSkeleton } from "@/components/late-skeleton";
import { LoadedContent } from "@/components/loaded-content";
import { Skeleton } from "@/components/ui/skeleton";

export type SettingRow<Key extends string> = AppSetting & { key: Key };

export const findSetting = <Key extends string>(settings: AppSetting[] | undefined, key: Key) =>
  settings?.find((setting): setting is SettingRow<Key> => setting.key === key);

interface LoadedSettingProps<Key extends string> {
  name: string;
  settingKey: Key;
  children: (setting: SettingRow<Key>) => ReactNode;
}

export function LoadedSetting<Key extends string>({
  name,
  settingKey,
  children,
}: LoadedSettingProps<Key>) {
  const query = useAppSettings();
  const setting = findSetting(query.data, settingKey);

  return (
    <LoadedContent name={name} query={query}>
      {setting && children(setting)}
      {query.isPending && (
        <LateSkeleton label={`Loading ${name}`}>
          <Skeleton className="h-9 w-full" />
        </LateSkeleton>
      )}
      {query.data && !setting && (
        <ErrorState
          title="This setting does not exist yet"
          description={`The database has no "${settingKey}" setting. A developer has to add it in a migration.`}
        />
      )}
    </LoadedContent>
  );
}
