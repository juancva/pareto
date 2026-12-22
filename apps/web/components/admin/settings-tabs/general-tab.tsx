"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useServerSyncedField } from "@repo/hooks";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { upsertAppSettingAction } from "@/lib/actions/app-settings";

interface GeneralTabContentProps {
  initialAppName: string;
}

export function GeneralTabContent({ initialAppName }: GeneralTabContentProps) {
  const router = useRouter();
  // Pristine: follows server changes (Realtime refresh). Dirty: the draft wins until saved.
  const appNameField = useServerSyncedField(initialAppName, initialAppName);
  const [isPending, startTransition] = useTransition();

  const trimmed = appNameField.value.trim();
  const isValid = trimmed.length >= 1 && trimmed.length <= 100;
  const isDirty = appNameField.isDirty && trimmed !== initialAppName;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || !isDirty || isPending) return;
    startTransition(async () => {
      const result = await upsertAppSettingAction({
        key: "app_name",
        value: trimmed,
        valueType: "string",
        isPublic: true,
      });
      if (result.error) {
        toast.error(result.error.message ?? "Could not save app name. Try again.");
        return;
      }
      appNameField.setValue(trimmed);
      appNameField.resetDirty();
      // Refresh server components so the admin sees the new app_name
      // immediately in their own sidebar/title without waiting for the
      // Realtime broadcast roundtrip. Other tabs/sessions are covered by
      // the app-settings <RealtimeRefreshListener /> mounted in the root layout.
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
