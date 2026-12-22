"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useServerSyncedField } from "@repo/hooks";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormAlert } from "@/components/form-alert";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { unwrapAction } from "@/lib/actions/types";
import { reportFailure } from "@/lib/errors/report-failure";
import { upsertAppSettingAction } from "@/lib/actions/app-settings";

interface GeneralTabContentProps {
  initialAppName: string;
}

export function GeneralTabContent({ initialAppName }: GeneralTabContentProps) {
  const router = useRouter();
  const appNameField = useServerSyncedField(initialAppName, initialAppName);
  const [isPending, startTransition] = useTransition();
  const [saveError, setSaveError] = useState<string | null>(null);

  const trimmed = appNameField.value.trim();
  const isValid = trimmed.length >= 1 && trimmed.length <= 100;
  const isDirty = appNameField.isDirty && trimmed !== initialAppName;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || !isDirty || isPending) return;
    startTransition(async () => {
      try {
        unwrapAction(
          await upsertAppSettingAction({
            key: "app_name",
            value: trimmed,
            valueType: "string",
            isPublic: true,
          }),
        );
      } catch (err) {
        setSaveError(errorText(reportFailure("general-tab.app-name", err)));
        return;
      }
      setSaveError(null);
      appNameField.setValue(trimmed);
      appNameField.resetDirty();
      router.refresh();
      toast.success("App name updated.");
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Application name</CardTitle>
        <CardDescription>
          Displayed in the browser tab, sidebar, marketing footer, and outgoing emails.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <div className="grid gap-2">
            <Label htmlFor="app-name">Application name</Label>
            <Input
              id="app-name"
              value={appNameField.value}
              onChange={(e) => appNameField.setValue(e.target.value)}
              placeholder="My Application"
              maxLength={100}
              required
              disabled={isPending}
              aria-invalid={!isValid}
              aria-describedby="app-name-hint"
            />
            <p id="app-name-hint" className="text-muted-foreground text-xs">
              Between 1 and 100 characters.
            </p>
          </div>
          <FormAlert message={saveError} />
          <div className="flex justify-end">
            <Button type="submit" disabled={!isValid || !isDirty || isPending}>
              {isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
