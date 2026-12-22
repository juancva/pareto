"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { ConflictDialog } from "@/components/admin/conflict-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import {
  AppSettingConflictError,
  useAppSettings,
  useUpsertAppSetting,
} from "@/lib/hooks/use-app-settings";

const APP_NAME_KEY = "app_name";

interface GeneralTabContentProps {
  initialAppName: string;
}

interface AppNameDraft {
  name: string;
  expectedUpdatedAt: string | undefined;
}

function useAppNameForm(initialAppName: string) {
  const router = useRouter();
  const { data: settings, isError } = useAppSettings();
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
          if (error instanceof AppSettingConflictError) setConflictOpen(true);
          else toast.error(error.message || "Could not save app name. Try again.");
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
  const hasLoadError = isError && settings === undefined;
  return {
    name,
    setName,
    save,
    isValid,
    canSave,
    isReady,
    isSaving: upsert.isPending,
    hasLoadError,
    conflict,
  };
}

function AppNameForm({ initialAppName }: GeneralTabContentProps) {
  const { name, setName, save, isValid, canSave, isReady, isSaving, hasLoadError, conflict } =
    useAppNameForm(initialAppName);

  if (hasLoadError) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" aria-hidden="true" />
        <AlertDescription>
          Could not load the application name. Try refreshing the page.
        </AlertDescription>
      </Alert>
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
          disabled={!isReady}
          aria-invalid={!isValid}
          aria-describedby="app-name-hint"
        />
        <p id="app-name-hint" className="text-muted-foreground text-xs">
          Between 1 and 100 characters.
        </p>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={!canSave}>
          {isSaving ? "Saving…" : "Save"}
        </Button>
      </div>
      <ConflictDialog title="Another admin changed the application name" {...conflict} />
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
