"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ConflictDialog } from "@/components/admin/conflict-dialog";
import { ErrorState } from "@/components/error-state";
import { FormAlert } from "@/components/form-alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { errorText, toAppError } from "@repo/db/errors";
import { useAppSettings, useUpsertAppSetting } from "@/lib/hooks/use-app-settings";

const APP_NAME_KEY = "app_name";

interface GeneralTabContentProps {
  initialAppName: string;
}

interface AppNameDraft {
  name: string;
  expectedUpdatedAt: string | undefined;
}

function isConflict(error: unknown): boolean {
  return toAppError(error).code === "conflict";
}

function useAppNameForm(initialAppName: string) {
  const router = useRouter();
  const { data: settings, error: loadError, refetch } = useAppSettings();
  const upsert = useUpsertAppSetting();
  const [draft, setDraft] = useState<AppNameDraft | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);

  const setting = settings?.find(({ key }) => key === APP_NAME_KEY);
  const savedName = typeof setting?.value === "string" ? setting.value : initialAppName;
  const name = draft?.name ?? savedName;
  const trimmed = name.trim();
  const isValid = trimmed.length >= 1 && trimmed.length <= 100;
  const canSave = isValid && draft !== null && trimmed !== savedName && !upsert.isPending;

  const setName = (next: string) =>
    setDraft((current) => ({
      name: next,
      expectedUpdatedAt: current ? current.expectedUpdatedAt : setting?.updatedAt,
    }));

  const save = () => {
    if (!canSave) return;
    upsert.mutate(
      {
        key: APP_NAME_KEY,
        value: trimmed,
        valueType: "string",
        isPublic: true,
        expectedUpdatedAt: draft.expectedUpdatedAt,
      },
      {
        onSuccess: () => {
          setDraft(null);
          router.refresh();
          toast.success("App name updated.");
        },
        onError: (error) => {
          if (isConflict(error)) setConflictOpen(true);
        },
      },
    );
  };

  const isReady = settings !== undefined && !upsert.isPending;
  const conflict = {
    open: conflictOpen,
    onOpenChange: setConflictOpen,
    onLoadLatest: () => setDraft(null),
  };
  const saveError = upsert.error && !isConflict(upsert.error) ? errorText(upsert.error) : null;
  return {
    name,
    setName,
    save,
    isValid,
    canSave,
    isReady,
    isSaving: upsert.isPending,
    saveError,
    loadError: settings === undefined ? loadError : null,
    retryLoad: () => refetch(),
    conflict,
  };
}

function AppNameForm({ initialAppName }: GeneralTabContentProps) {
  const { name, setName, save, isValid, canSave, isReady, isSaving, ...status } =
    useAppNameForm(initialAppName);

  if (status.loadError) {
    return (
      <ErrorState
        title="Could not load the application name"
        description={errorText(status.loadError)}
        onRetry={status.retryLoad}
      />
    );
  }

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
      <CardContent>
        <AppNameForm initialAppName={initialAppName} />
      </CardContent>
    </Card>
  );
}
