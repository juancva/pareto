"use client";

import { useCallback, useState } from "react";
import { AlertCircle } from "lucide-react";
import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "@/components/ui/sonner";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { useLegalPages, LegalPageConflictError, legalKeys } from "@pareto/hooks";
import type { LegalPage } from "@pareto/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";
import {
  useNotificationFlags,
  useToggleNotificationFlag,
} from "@/lib/hooks/use-notification-flags";
import type { NotificationFlagKey } from "@/lib/notifications/flag-keys";

const ADMIN_SETTINGS_TABS = ["notifications", "legal"] as const;

interface AdminSettingsTabsProps {
  initialLegalPages: LegalPage[];
}

export function AdminSettingsTabs({ initialLegalPages }: AdminSettingsTabsProps) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(ADMIN_SETTINGS_TABS)
      .withDefault("notifications")
      .withOptions({ history: "replace" }),
  );

  const handleTabChange = useCallback(
    (value: string) => {
      if ((ADMIN_SETTINGS_TABS as readonly string[]).includes(value)) {
        void setTab(value as (typeof ADMIN_SETTINGS_TABS)[number]);
      }
    },
    [setTab],
  );

  return (
    <Tabs className="w-full min-w-0 gap-6" value={tab} onValueChange={handleTabChange}>
      <div className="border-border/40 border-b pb-6">
        <TabsList
          className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden"
          aria-label="Admin settings"
        >
          <TabsTrigger className="flex-none" value="notifications">
            Notifications
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="legal">
            Legal
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="notifications" className="flex flex-col gap-6">
        <NotificationsTabContent />
      </TabsContent>

      <LegalTabContent initialLegalPages={initialLegalPages} />
    </Tabs>
  );
}

// ─── Notifications tab ───────────────────────────────────────────────────────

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

function NotificationsTabContent() {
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

// ─── Legal tab (unchanged from prior implementation) ─────────────────────────

const LEGAL_SUBTABS = ["terms", "privacy"] as const;

function LegalPageMissingState({ slug }: { slug: "terms" | "privacy" }) {
  const labels = {
    terms: "Terms of Service",
    privacy: "Privacy Policy",
  } as const;
  return (
    <Card className="py-0">
      <CardContent className="py-8 text-center">
        <p className="text-muted-foreground text-sm">
          No {labels[slug]} content found. Check that the database seed ran correctly, or contact an
          administrator.
        </p>
      </CardContent>
    </Card>
  );
}

function LegalTabContent({ initialLegalPages }: { initialLegalPages: LegalPage[] }) {
  const { data: legalPages } = useLegalPages(initialLegalPages);
  const queryClient = useQueryClient();
  /**
   * Save handler routed through a server action so HTML is sanitized
   * server-side before reaching the RPC. The shared useUpsertLegalPage hook
   * (packages/hooks) talks to the RPC directly and is intentionally bypassed
   * here so an admin cookie cannot store XSS payloads via the editor or via
   * a hand-crafted client call (Wave 3B).
   */
  const handleSave = async (data: {
    slug: "terms" | "privacy";
    title: string;
    contentHtml: string;
    isPublished: boolean;
    expectedUpdatedAt: string | null;
  }) => {
    const result = await upsertLegalPageAction(data);
    if (result.error) {
      if (result.error.code === "conflict") {
        // RPC's optimistic-concurrency raise. We cannot recover the live
        // timestamp from the action surface (DETAIL is consumed inside
        // withAction). The Realtime push will land within ~1s and the
        // editor's Realtime-driven baseline sync handles the rest.
        throw new LegalPageConflictError(null, result.error.message);
      }
      throw new Error(result.error.message);
    }
    queryClient.invalidateQueries({ queryKey: legalKeys.all });
    return { updatedAt: result.data.updatedAt };
  };
  const [subtab, setSubtab] = useQueryState(
    "subtab",
    parseAsStringLiteral(LEGAL_SUBTABS).withDefault("terms").withOptions({ clearOnDefault: true }),
  );

  const termsPage = legalPages?.find((p) => p.slug === "terms");
  const privacyPage = legalPages?.find((p) => p.slug === "privacy");

  return (
    <TabsContent value="legal" className="flex flex-col gap-6">
      <Tabs
        value={subtab}
        onValueChange={(v) => setSubtab(v as (typeof LEGAL_SUBTABS)[number])}
        className="gap-6"
      >
        <TabsList
          variant="line"
          aria-label="Legal pages"
          className="border-border/40 w-full justify-start border-b"
        >
          <TabsTrigger
            value="terms"
            className="flex-none data-active:border-transparent data-active:bg-transparent"
          >
            Terms of Service
          </TabsTrigger>
          <TabsTrigger
            value="privacy"
            className="flex-none data-active:border-transparent data-active:bg-transparent"
          >
            Privacy Policy
          </TabsTrigger>
        </TabsList>

        <TabsContent value="terms">
          {termsPage ? (
            <LegalPageEditor
              slug="terms"
              initialContent={termsPage.contentHtml}
              updatedAt={termsPage.updatedAt}
              updatedByName={termsPage.updatedByName ?? null}
              onSave={handleSave}
            />
          ) : (
            <LegalPageMissingState slug="terms" />
          )}
        </TabsContent>
        <TabsContent value="privacy">
          {privacyPage ? (
            <LegalPageEditor
              slug="privacy"
              initialContent={privacyPage.contentHtml}
              updatedAt={privacyPage.updatedAt}
              updatedByName={privacyPage.updatedByName ?? null}
              onSave={handleSave}
            />
          ) : (
            <LegalPageMissingState slug="privacy" />
          )}
        </TabsContent>
      </Tabs>
    </TabsContent>
  );
}
