"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { LoadedSetting } from "@/components/admin/settings-tabs/loaded-setting";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { isConflict, useEditVersion, useServerSyncedField, type AppSetting } from "@repo/hooks";
import { APP_NAME_MAX_LENGTH, appNameSchema } from "@repo/validators";
import { useUpdateAppSetting } from "@/lib/hooks/use-app-settings";
import { APP_NAME_KEY } from "@/lib/settings/flags";

function useAppNameForm(setting: AppSetting) {
  const router = useRouter();
  const update = useUpdateAppSetting();
  const [conflictOpen, setConflictOpen] = useState(false);

  const savedName = typeof setting.value === "string" ? setting.value : "";
  const name = useServerSyncedField(savedName);
  const { version } = useEditVersion(setting.updatedAt, name.isDirty);
  const parsed = appNameSchema.safeParse(name.value);
  const canSave = parsed.success && name.isDirty && parsed.data !== savedName && !update.isPending;

  const save = () => {
    if (!canSave) return;
    update.mutate(
      { key: APP_NAME_KEY, value: parsed.data, expectedUpdatedAt: version },
      {
        onSuccess: () => {
          name.loadLatest();
          router.refresh();
          toast.success("App name updated.");
        },
        onError: (error) => setConflictOpen(isConflict(error)),
      },
    );
  };

  return {
    name: name.value,
    setName: name.setValue,
    save,
    isValid: parsed.success,
    canSave,
    isSaving: update.isPending,
    saveError: update.error && !isConflict(update.error) ? errorText(update.error) : null,
    conflict: {
      open: conflictOpen,
      onOpenChange: setConflictOpen,
      onLoadLatest: name.loadLatest,
    },
  };
}

function AppNameForm({ setting }: { setting: AppSetting }) {
  const { name, setName, save, isValid, canSave, isSaving, ...status } = useAppNameForm(setting);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="grid gap-2">
        <Label htmlFor="app-name">Application name</Label>
        <Input
          id="app-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="My Application"
          maxLength={APP_NAME_MAX_LENGTH}
          required
          aria-required="true"
          disabled={isSaving}
          aria-invalid={!isValid}
          aria-describedby="app-name-hint"
        />
        <p id="app-name-hint" className="text-muted-foreground text-xs">
          Between 1 and {APP_NAME_MAX_LENGTH} characters.
        </p>
      </div>
      <FormAlert message={status.saveError} />
      <div className="flex justify-end">
        <Button type="submit" disabled={!canSave}>
          {isSaving ? "Saving…" : "Save"}
        </Button>
      </div>
      <ConflictDialog title="Another admin changed the application name" {...status.conflict} />
    </form>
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
