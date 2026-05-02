"use client";

import { useState } from "react";
import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  TableWithOverflowHint,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Separator } from "@/components/ui/separator";
import { AlertTriangle, Check, Info, Minus } from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { BrandSettingsForm } from "@/components/admin/brand-settings-form";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { useLegalPages, LegalPageConflictError, legalKeys } from "@blueprint/hooks";
import type { LegalPage } from "@blueprint/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";
import type { BrandSettings } from "@/types/brand-settings";

const ADMIN_SETTINGS_TABS = [
  "general",
  "auth-security",
  "notifications",
  "roles-permissions",
  "legal",
] as const;

const CONFIRMATION_PHRASE = "RESET APPLICATION";

// ---------- Roles & Permissions read-only data (ADR-0046) ----------

type PermissionLevel = "full" | "read" | "none";

interface PermissionCell {
  level: PermissionLevel;
  description: string;
}

const ROLES = ["Admin", "Member", "Viewer"] as const;

const PERMISSIONS: Record<string, Record<(typeof ROLES)[number], PermissionCell>> = {
  "User management": {
    Admin: { level: "full", description: "Create, edit, deactivate, and assign roles" },
    Member: { level: "read", description: "View user list and profiles" },
    Viewer: { level: "read", description: "View user list only" },
  },
  "Audit logs": {
    Admin: { level: "full", description: "View and export all audit entries" },
    Member: { level: "read", description: "View own audit entries" },
    Viewer: { level: "none", description: "No access" },
  },
  "App settings": {
    Admin: { level: "full", description: "View and modify all settings" },
    Member: { level: "none", description: "No access" },
    Viewer: { level: "none", description: "No access" },
  },
  "Content management": {
    Admin: { level: "full", description: "Create, edit, publish, and delete content" },
    Member: { level: "full", description: "Create and edit own content" },
    Viewer: { level: "read", description: "View published content only" },
  },
  Billing: {
    Admin: { level: "full", description: "Manage subscriptions and payment methods" },
    Member: { level: "read", description: "View invoices and current plan" },
    Viewer: { level: "none", description: "No access" },
  },
};

function PermissionBadge({ cell }: { cell: PermissionCell }) {
  const variants: Record<
    PermissionLevel,
    { label: string; icon: React.ReactNode; variant: "default" | "secondary" | "outline" }
  > = {
    full: { label: "Full", icon: <Check className="size-3" aria-hidden />, variant: "default" },
    read: { label: "Read", icon: <Info className="size-3" aria-hidden />, variant: "secondary" },
    none: { label: "None", icon: <Minus className="size-3" aria-hidden />, variant: "outline" },
  };

  const { label, icon, variant } = variants[cell.level];

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant={variant} className="cursor-default gap-1">
          {icon}
          {label}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <p className="max-w-48 text-xs">{cell.description}</p>
      </TooltipContent>
    </Tooltip>
  );
}

// ---------- Main component ----------

interface AdminSettingsTabsProps {
  initialBrandSettings: BrandSettings | null;
  initialLegalPages: LegalPage[];
}

export function AdminSettingsTabs({
  initialBrandSettings,
  initialLegalPages,
}: AdminSettingsTabsProps) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(ADMIN_SETTINGS_TABS)
      .withDefault("general")
      .withOptions({ history: "replace" }),
  );

  // Danger zone state
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const isResetConfirmed = confirmText === CONFIRMATION_PHRASE;

  const handleResetDialogChange = (open: boolean) => {
    if (!open) {
      setConfirmText("");
      setPassword("");
    }
  };

  return (
    <Tabs
      className="w-full min-w-0 gap-6"
      value={tab}
      onValueChange={(value) => {
        if ((ADMIN_SETTINGS_TABS as readonly string[]).includes(value)) {
          void setTab(value as (typeof ADMIN_SETTINGS_TABS)[number]);
        }
      }}
    >
      <div className="border-border/40 border-b pb-6">
        <TabsList
          className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden"
          aria-label="Admin settings"
        >
          <TabsTrigger className="flex-none" value="general">
            General
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="auth-security">
            Auth & security
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="notifications">
            Notifications
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="roles-permissions">
            Roles & permissions
          </TabsTrigger>
          <TabsTrigger className="flex-none" value="legal">
            Legal
          </TabsTrigger>
        </TabsList>
      </div>

      {/* ---- General ---- */}
      <TabsContent value="general" className="flex flex-col gap-6">
        <BrandSettingsForm initialSettings={initialBrandSettings} />

        {/* Danger Zone */}
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-5" />
              Danger zone
            </CardTitle>
            <CardDescription>
              Destructive actions that affect the entire application. These cannot be undone.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium">Reset application data</p>
                <p className="text-muted-foreground text-sm">
                  Remove all user-generated content and reset to default state. User accounts are
                  preserved.
                </p>
              </div>
              <AlertDialog onOpenChange={handleResetDialogChange}>
                <AlertDialogTrigger asChild>
                  <Button className="shrink-0 sm:self-auto" variant="destructive" size="sm">
                    Reset data
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Reset application data</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete all user-generated content. User accounts will be
                      preserved. This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>

                  <div className="grid gap-4 py-2">
                    <div className="grid gap-2">
                      <Label htmlFor="admin-password">Admin password</Label>
                      <Input
                        id="admin-password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="confirm-reset">
                        Type <strong>{CONFIRMATION_PHRASE}</strong> to confirm
                      </Label>
                      <Input
                        id="confirm-reset"
                        value={confirmText}
                        onChange={(e) => setConfirmText(e.target.value)}
                        placeholder={CONFIRMATION_PHRASE}
                        autoComplete="off"
                      />
                    </div>
                  </div>

                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      disabled={!isResetConfirmed || password.length === 0}
                      variant="destructive"
                      onClick={(e) => {
                        e.preventDefault();
                        toast.error("Not yet implemented");
                        // TODO: Implement reset RPC with re-auth
                      }}
                    >
                      Reset application data
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      {/* ---- Auth & Security ---- */}
      <TabsContent value="auth-security" className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Authentication</CardTitle>
            <CardDescription>Configure how users sign up and sign in.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <Label htmlFor="email-confirmation">Require email confirmation</Label>
                <p className="text-muted-foreground text-sm">
                  New users must verify their email before accessing the app.
                </p>
              </div>
              <Switch className="shrink-0" id="email-confirmation" disabled />
            </div>

            <Separator />

            <div className="grid gap-3">
              <Label>Minimum password strength</Label>
              <RadioGroup defaultValue="medium" disabled className="gap-3">
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="low" id="pw-low" />
                  <Label htmlFor="pw-low" className="font-normal">
                    Low (8+ characters)
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="medium" id="pw-medium" />
                  <Label htmlFor="pw-medium" className="font-normal">
                    Medium (8+ chars, mixed case + number)
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="high" id="pw-high" />
                  <Label htmlFor="pw-high" className="font-normal">
                    High (12+ chars, mixed case + number + symbol)
                  </Label>
                </div>
              </RadioGroup>
            </div>

            <Separator />

            <div className="grid gap-2">
              <Label htmlFor="session-timeout">Session timeout</Label>
              <Select disabled defaultValue="24h">
                <SelectTrigger id="session-timeout" className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1h">1 hour</SelectItem>
                  <SelectItem value="8h">8 hours</SelectItem>
                  <SelectItem value="24h">24 hours</SelectItem>
                  <SelectItem value="7d">7 days</SelectItem>
                  <SelectItem value="30d">30 days</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-muted-foreground text-xs">
                Inactive sessions are automatically expired after this duration.
              </p>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      {/* ---- System Notifications ---- */}
      <TabsContent value="notifications" className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>System notifications</CardTitle>
            <CardDescription>
              Control which notifications the system sends to users and admins.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              {
                id: "notif-welcome",
                label: "Welcome email",
                description: "Send a welcome email to new users after sign-up.",
              },
              {
                id: "notif-password-change",
                label: "Password change confirmation",
                description: "Notify users when their password is changed.",
              },
              {
                id: "notif-login-new-device",
                label: "New device login alert",
                description: "Alert users when their account is accessed from a new device.",
              },
              {
                id: "notif-admin-new-user",
                label: "New user registration (admin)",
                description: "Notify admins when a new user registers.",
              },
              {
                id: "notif-admin-error",
                label: "System error alerts (admin)",
                description: "Notify admins when critical system errors occur.",
              },
            ].map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <Label htmlFor={item.id}>{item.label}</Label>
                  <p className="text-muted-foreground text-sm">{item.description}</p>
                </div>
                <Switch className="shrink-0" id={item.id} disabled />
              </div>
            ))}
          </CardContent>
        </Card>
      </TabsContent>

      {/* ---- Roles & Permissions (READ-ONLY per ADR-0046) ---- */}
      <TabsContent value="roles-permissions" className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Roles & permissions</CardTitle>
            <CardDescription>
              Overview of system roles and their permissions. This matrix is read-only; role
              definitions are managed through database policies (ADR-0046).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TooltipProvider>
              <TableWithOverflowHint overflowScrollFrameClassName="">
                <caption className="sr-only">Role permissions matrix</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-48">Permission</TableHead>
                    {ROLES.map((role) => (
                      <TableHead key={role} className="text-center">
                        {role}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(PERMISSIONS).map(([permission, roles]) => (
                    <TableRow key={permission}>
                      <TableCell className="font-medium">{permission}</TableCell>
                      {ROLES.map((role) => (
                        <TableCell key={role} className="text-center">
                          <PermissionBadge cell={roles[role]} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </TableWithOverflowHint>
            </TooltipProvider>

            <p className="text-muted-foreground mt-4 text-xs">
              Permissions are enforced via Row Level Security (RLS) policies. To modify role
              definitions, update the database policies and migration files. Hover over a badge to
              see the specific access level for each role.
            </p>
          </CardContent>
        </Card>
      </TabsContent>

      {/* ---- Legal ---- */}
      <LegalTabContent initialLegalPages={initialLegalPages} />
    </Tabs>
  );
}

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
    <TabsContent value="legal">
      <Tabs
        value={subtab}
        onValueChange={(v) => setSubtab(v as (typeof LEGAL_SUBTABS)[number])}
        className="gap-6"
      >
        <TabsList variant="line" aria-label="Legal pages" className="w-full justify-start border-b">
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
