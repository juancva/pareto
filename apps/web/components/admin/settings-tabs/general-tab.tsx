"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { LoadedContent } from "@/components/loaded-content";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { isConflict, useAppSettings, useEditVersion, useServerSyncedField } from "@repo/hooks";
import { useUpsertAppSetting } from "@/lib/hooks/use-app-settings";

const APP_NAME_KEY = "app_name";

interface GeneralTabContentProps {
  initialAppName: string;
}

function useAppNameForm(initialAppName: string) {
  const router = useRouter();
  const query = useAppSettings();
  const upsert = useUpsertAppSetting();
  const [conflictOpen, setConflictOpen] = useState(false);

  const setting = query.data?.find(({ key }) => key === APP_NAME_KEY);
  const savedName = typeof setting?.value === "string" ? setting.value : initialAppName;
  const name = useServerSyncedField(savedName, "");
  const { version } = useEditVersion(setting?.updatedAt, name.isDirty);
  const trimmed = name.value.trim();
  const isValid = trimmed.length >= 1 && trimmed.length <= 100;
  const canSave = isValid && name.isDirty && trimmed !== savedName && !upsert.isPending;

  const save = () => {
    if (!canSave) return;
    upsert.mutate(
      { key: APP_NAME_KEY, value: trimmed, expectedUpdatedAt: version },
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
    isValid,
    canSave,
    isReady: query.data !== undefined && !upsert.isPending,
    isSaving: upsert.isPending,
    saveError: upsert.error && !isConflict(upsert.error) ? errorText(upsert.error) : null,
    query,
    conflict: {
      open: conflictOpen,
      onOpenChange: setConflictOpen,
      onLoadLatest: name.loadLatest,
    },
  };
}

function AppNameForm({ initialAppName }: GeneralTabContentProps) {
  const { name, setName, save, isValid, canSave, isReady, isSaving, ...status } =
    useAppNameForm(initialAppName);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save();
  };

  return (
    <LoadedContent name="the application name" query={status.query}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <div className="grid gap-2">
          <Label htmlFor="app-name">Application name</Label>
          <Input
            id="app-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="My Application"
            maxLength={100}
            required
            aria-required="true"
            disabled={!isReady}
            aria-invalid={!isValid}
            aria-describedby="app-name-hint"
          />
          <p id="app-name-hint" className="text-muted-foreground text-xs">
            Between 1 and 100 characters.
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
    </LoadedContent>
  );
}

export function GeneralTabContent({ initialAppName }: GeneralTabContentProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Application name</CardTitle>
        <CardDescription>
          Displayed in the browser tab, sidebar, marketing footer, and outgoing emails.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <AppNameForm initialAppName={initialAppName} />
      </CardContent>
    </Card>
  );
}
