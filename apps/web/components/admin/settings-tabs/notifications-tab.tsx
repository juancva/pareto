"use client";

import { Lock } from "lucide-react";
import { LoadedContent } from "@/components/loaded-content";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "@/components/ui/sonner";
import { errorText } from "@repo/db/errors";
import { useAppSettings, type AppSetting } from "@repo/hooks";
import { useUpsertAppSetting } from "@/lib/hooks/use-app-settings";
import { parseBooleanSetting, WELCOME_EMAIL_KEY } from "@/lib/settings/flags";

interface NotificationInfoItem {
  id: string;
  label: string;
  description: string;
  explainer: string;
}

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
  const query = useAppSettings();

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
        <LoadedContent name="the notification settings" query={query}>
          {query.data ? (
            <>
              <WelcomeEmailToggle
                setting={query.data.find(({ key }) => key === WELCOME_EMAIL_KEY)}
              />
              <Separator />
              {NOTIFICATION_INFO.map((item) => (
                <AlwaysOnNotification key={item.id} item={item} />
              ))}
            </>
          ) : (
            <NotificationsLoading />
          )}
        </LoadedContent>
      </CardContent>
    </Card>
  );
}

function WelcomeEmailToggle({ setting }: { setting: AppSetting | undefined }) {
  const upsert = useUpsertAppSetting();

  const save = (value: boolean) =>
    upsert.mutate(
      { key: WELCOME_EMAIL_KEY, value, expectedUpdatedAt: setting?.updatedAt },
      {
        onError: (error) => {
          toast.error("Could not update welcome email", { description: errorText(error) });
        },
      },
    );

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <Label htmlFor={WELCOME_EMAIL_KEY}>Welcome email</Label>
        <p className="text-muted-foreground text-sm">
          Send a welcome email to new users after sign-up.
        </p>
      </div>
      <Switch
        className="shrink-0"
        id={WELCOME_EMAIL_KEY}
        checked={parseBooleanSetting(setting?.value)}
        disabled={upsert.isPending}
        onCheckedChange={save}
      />
    </div>
  );
}

function AlwaysOnNotification({ item }: { item: NotificationInfoItem }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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
  );
}

function NotificationsLoading() {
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
