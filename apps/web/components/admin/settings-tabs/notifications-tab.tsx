"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "@/components/ui/sonner";
import { useNotificationFlags } from "@pareto/hooks";
import type { NotificationFlagKey } from "@pareto/hooks";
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
      <CardContent className="flex flex-col gap-4">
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
