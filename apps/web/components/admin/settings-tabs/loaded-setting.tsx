"use client";

import type { ReactNode } from "react";
import { useAppSettings, type AppSetting } from "@repo/hooks";
import { ErrorState } from "@/components/error-state";
import { LoadedContent } from "@/components/loaded-content";
import { Skeleton } from "@/components/ui/skeleton";

interface LoadedSettingProps {
  name: string;
  settingKey: string;
  children: (setting: AppSetting) => ReactNode;
}

export function LoadedSetting({ name, settingKey, children }: LoadedSettingProps) {
  const query = useAppSettings();
  const setting = query.data?.find(({ key }) => key === settingKey);

  return (
    <LoadedContent name={name} query={query}>
      {setting && children(setting)}
      {!query.data && <Skeleton className="h-9 w-full" />}
      {query.data && !setting && (
        <ErrorState
          title="This setting does not exist yet"
          description={`The database has no "${settingKey}" setting. A developer has to add it in a migration.`}
        />
      )}
    </LoadedContent>
  );
}
