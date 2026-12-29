"use client";

import { useRouter } from "next/navigation";
import type { AppSetting } from "@repo/hooks";
import { APP_NAME_MAX_LENGTH, appNameSchema } from "@repo/validators";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { NameForm } from "@/components/name-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { useUpdateAppSetting } from "@/lib/hooks/use-app-settings";
import { APP_NAME_KEY } from "@/lib/settings/flags";

function AppNameForm({ setting: { value, updatedAt } }: { setting: AppSetting }) {
  const router = useRouter();
  const update = useUpdateAppSetting();

  return (
    <NameForm
      id="app-name"
      label="Application name"
      hint={`Between 1 and ${APP_NAME_MAX_LENGTH} characters.`}
      placeholder="My Application"
      conflictTitle="Another admin changed the application name"
      schema={appNameSchema}
      saved={{ name: typeof value === "string" ? value : "", updatedAt }}
      change={update}
      onSave={({ name, ...version }, options) =>
        update.mutate({ key: APP_NAME_KEY, value: name, ...version }, options)
      }
      onSaved={() => {
        router.refresh();
        toast.success("App name updated.");
      }}
    />
  );
}

export function GeneralTabContent() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Application name</CardTitle>
        <CardDescription>
          Displayed in the browser tab, sidebar, marketing footer, and outgoing emails.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <LoadedSetting name="the application name" settingKey={APP_NAME_KEY}>
          {(setting) => <AppNameForm setting={setting} />}
        </LoadedSetting>
      </CardContent>
    </Card>
  );
}
