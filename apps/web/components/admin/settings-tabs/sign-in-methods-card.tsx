"use client";

import { useState, type MouseEvent } from "react";
import { AlertCircle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FormAlert } from "@/components/form-alert";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { useAppSettings, useUpsertAppSetting } from "@/lib/hooks/use-app-settings";
import { AUTH_MAGIC_LINK_KEY, parseBooleanSetting } from "@/lib/settings/flags";

function useMagicLinkSetting() {
  const { data, isLoading, isError } = useAppSettings();
  const upsert = useUpsertAppSetting();

  const setting = data?.find(({ key }) => key === AUTH_MAGIC_LINK_KEY);
  const enabled = parseBooleanSetting(setting?.value);

  const setFlag = (value: boolean, onSaved?: () => void) => {
    upsert.mutate(
      {
        key: AUTH_MAGIC_LINK_KEY,
        value,
        valueType: "boolean",
        isPublic: true,
        expectedUpdatedAt: setting?.updatedAt,
      },
      {
        onSuccess: () => {
          toast.success(value ? "Magic-link sign-in enabled." : "Magic-link sign-in disabled.");
          onSaved?.();
        },
        onError: (error) => {
          if (!value) return;
          toast.error("Could not update magic-link sign-in", { description: errorText(error) });
        },
      },
    );
  };

  return {
    enabled,
    isLoading,
    isError,
    isSaving: upsert.isPending,
    saveError: upsert.error,
    forgetSaveError: upsert.reset,
    setFlag,
  };
}

export function SignInMethodsCard() {
  const { enabled, isLoading, isError, isSaving, saveError, forgetSaveError, setFlag } =
    useMagicLinkSetting();
  const [confirmingDisable, setConfirmingDisable] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign-in methods</CardTitle>
        <CardDescription>
          Control which sign-in options the login page offers. Changes apply live to all open
          sessions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <SignInMethodsLoading />
        ) : isError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertDescription>
              Could not load sign-in settings. Try refreshing the page.
            </AlertDescription>
          </Alert>
        ) : (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <Label htmlFor={AUTH_MAGIC_LINK_KEY}>Magic link (passwordless)</Label>
              <p className="text-muted-foreground text-sm">
                Show the &ldquo;Sign in without password&rdquo; option on the login page. Links
                already sent keep working.
              </p>
            </div>
            <Switch
              className="shrink-0"
              id={AUTH_MAGIC_LINK_KEY}
              checked={enabled}
              disabled={isSaving}
              onCheckedChange={(value) => {
                if (value) {
                  setFlag(true);
                } else {
                  forgetSaveError();
                  setConfirmingDisable(true);
                }
              }}
            />
          </div>
        )}

        <DisableMagicLinkDialog
          open={confirmingDisable}
          isSaving={isSaving}
          error={saveError}
          onOpenChange={(open) => !isSaving && setConfirmingDisable(open)}
          onConfirm={(event) => {
            event.preventDefault();
            setFlag(false, () => setConfirmingDisable(false));
          }}
        />
      </CardContent>
    </Card>
  );
}

interface DisableMagicLinkDialogProps {
  open: boolean;
  isSaving: boolean;
  error: Error | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (event: MouseEvent) => void;
}

function DisableMagicLinkDialog({
  open,
  isSaving,
  error,
  onOpenChange,
  onConfirm,
}: DisableMagicLinkDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Disable magic-link sign-in?</AlertDialogTitle>
          <AlertDialogDescription>
            Users will no longer see the &ldquo;Sign in without password&rdquo; option on the login
            page and will need their password to sign in. Magic links already sent keep working. You
            can re-enable this at any time.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={error && errorText(error)} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSaving}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isSaving}>
            Disable
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function SignInMethodsLoading() {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-col gap-2">
        <Skeleton className="h-4 w-full max-w-40" />
        <Skeleton className="h-3 w-full max-w-72" />
      </div>
      <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
    </div>
  );
}
