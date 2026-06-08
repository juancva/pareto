"use client";

import { useState } from "react";
import { AlertCircle, Lock } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "@/components/ui/sonner";
import { useNotificationFlags } from "@repo/hooks";
import type { NotificationFlagKey } from "@repo/hooks";
import { useToggleNotificationFlag } from "@/lib/hooks/use-notification-flags";

interface NotificationToggleItem {
  key: NotificationFlagKey;
  label: string;
  description: string;
}

const NOTIFICATION_TOGGLES: ReadonlyArray<NotificationToggleItem> = [
  {
    key: "email_welcome_enabled",
    label: "Welcome email",
    description: "Send a welcome email to new users after sign-up.",
  },
];

interface NotificationInfoItem {
  id: string;
  label: string;
  description: string;
  explainer: string;
}

// Always-on transactional emails. These are triggered by an explicit user action
// (recovery / passwordless sign-in), so they cannot be disabled without breaking
// the flow. Shown for transparency, with a popover explaining why the toggle is locked.
const NOTIFICATION_INFO: ReadonlyArray<NotificationInfoItem> = [
  {
    id: "email_password_reset",
    label: "Password reset",
    description: "Sent when a user requests to reset their password.",
    explainer: "Always on. Disabling this would lock users out of account recovery.",
  },
  {
    id: "email_magic_link",
    label: "Magic link sign-in",
    description: "Sent when a user requests a passwordless sign-in link.",
    explainer: "Always on. This email is only sent when a user explicitly asks for it.",
  },
];

export function NotificationsTabContent() {
  const { data, isLoading, isError } = useNotificationFlags();
  const toggle = useToggleNotificationFlag();
  // Per-key pending state so toggling one switch never disables the others.
  // The hook's `isPending` is mutation-instance-wide; we need per-row.
  const [pendingKey, setPendingKey] = useState<NotificationFlagKey | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>System notifications</CardTitle>
        <CardDescription>
          Control which notifications the system sends to users. Changes propagate to all admin
          sessions in real time.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {isLoading ? (
          <NotificationsLoading />
        ) : isError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertDescription>
              Could not load notification settings. Try refreshing the page.
            </AlertDescription>
          </Alert>
        ) : (
          NOTIFICATION_TOGGLES.map((item) => {
            const checked = data?.[item.key] ?? true;
            return (
              <div
                key={item.key}
                className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0">
                  <Label htmlFor={item.key}>{item.label}</Label>
                  <p className="text-muted-foreground text-sm">{item.description}</p>
                </div>
                <Switch
                  className="shrink-0"
                  id={item.key}
                  checked={checked}
                  disabled={pendingKey === item.key}
                  onCheckedChange={(value) => {
                    setPendingKey(item.key);
                    toggle.mutate(
                      { key: item.key, value },
                      {
                        onSettled: () => setPendingKey(null),
                        onError: () => {
                          toast.error(`Could not update ${item.label.toLowerCase()}. Try again.`);
                        },
                      },
                    );
                  }}
                />
              </div>
            );
          })
        )}

        {!isLoading && !isError && <Separator />}

        {!isLoading &&
          !isError &&
          NOTIFICATION_INFO.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor={item.id}>{item.label}</Label>
                  <Popover>
                    <PopoverTrigger
                      type="button"
                      aria-label={`Why ${item.label} can't be turned off`}
                      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <Lock className="size-3.5" aria-hidden="true" />
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-64">
                      <PopoverDescription>{item.explainer}</PopoverDescription>
                    </PopoverContent>
                  </Popover>
                </div>
                <p className="text-muted-foreground text-sm">{item.description}</p>
              </div>
              <Switch className="shrink-0" id={item.id} checked disabled aria-readonly="true" />
            </div>
          ))}
      </CardContent>
    </Card>
  );
}

function NotificationsLoading() {
  return (
    <div className="flex flex-col gap-4">
      {NOTIFICATION_TOGGLES.map((item) => (
        <div
          key={item.key}
          className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex min-w-0 flex-col gap-2">
            <Skeleton className="h-4 w-full max-w-40" />
            <Skeleton className="h-3 w-full max-w-72" />
          </div>
          <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}
