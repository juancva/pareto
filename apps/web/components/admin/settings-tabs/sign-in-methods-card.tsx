"use client";

import { useState } from "react";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { useAppSettings, useUpsertAppSetting } from "@/lib/hooks/use-app-settings";

const MAGIC_LINK_KEY = "auth_magic_link_enabled";

/**
 * Admin toggle for magic-link availability as a LOGIN METHOD (distinct from
 * the always-on magic-link EMAIL row in the Notifications tab: that email is
 * sent on request; this flag controls whether the login page offers the
 * "Sign in without password" option at all).
 *
 * Disabling is confirmed via AlertDialog because it changes what every
 * visitor sees on /login. Propagation is live: the app_settings UPDATE
 * broadcasts settings_changed; the login page (anon) re-renders via
 * AppSettingsRealtimeListener, other admin sessions via useAppSettings.
 *
 * UI-availability only: GoTrue's OTP endpoint stays enabled, so links
 * already sent keep working.
 */
export function SignInMethodsCard() {
  const { data, isLoading, isError } = useAppSettings();
  const upsert = useUpsertAppSetting();
  const [confirmingDisable, setConfirmingDisable] = useState(false);

  const rawValue = data?.find((setting) => setting.key === MAGIC_LINK_KEY)?.value;
  // Fail open like the login page: missing/malformed row = enabled.
  const enabled = typeof rawValue === "boolean" ? rawValue : true;

  const setFlag = (value: boolean) => {
    upsert.mutate(
      { key: MAGIC_LINK_KEY, value, valueType: "boolean", isPublic: true },
      {
        onSuccess: () => {
          toast.success(value ? "Magic-link sign-in enabled." : "Magic-link sign-in disabled.");
        },
        onError: () => {
          toast.error("Could not update magic-link sign-in. Try again.");
        },
      },
    );
  };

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
              <Label htmlFor={MAGIC_LINK_KEY}>Magic link (passwordless)</Label>
              <p className="text-muted-foreground text-sm">
                Show the &ldquo;Sign in without password&rdquo; option on the login page. Links
                already sent keep working.
              </p>
            </div>
            <Switch
              className="shrink-0"
              id={MAGIC_LINK_KEY}
              checked={enabled}
              disabled={upsert.isPending}
              onCheckedChange={(value) => {
                if (value) {
                  setFlag(true);
                } else {
                  setConfirmingDisable(true);
                }
              }}
            />
          </div>
        )}

        <AlertDialog open={confirmingDisable} onOpenChange={setConfirmingDisable}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Disable magic-link sign-in?</AlertDialogTitle>
              <AlertDialogDescription>
                Users will no longer see the &ldquo;Sign in without password&rdquo; option on the
                login page and will need their password to sign in. Magic links already sent keep
                working. You can re-enable this at any time.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => setFlag(false)}>Disable</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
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
