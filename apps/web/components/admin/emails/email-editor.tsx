"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, PanelLeft } from "lucide-react";
import { useEmailTemplates } from "@repo/hooks";
import { cn } from "@repo/utils";
import { EmailFields } from "@/components/admin/emails/email-fields";
import { EmailHistory } from "@/components/admin/emails/email-history";
import { EmailPreview } from "@/components/admin/emails/email-preview";
import { EmailSheet, EmailSidebar } from "@/components/admin/emails/email-sidebar";
import { LastEdit } from "@/components/admin/emails/last-edit";
import { NotInUseBadge } from "@/components/admin/emails/not-in-use-badge";
import { VariableButton } from "@/components/admin/emails/variable-picker";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ConnectionNotice } from "@/components/connection-notice";
import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { LateSkeleton } from "@/components/late-skeleton";
import { LoadedContent } from "@/components/loaded-content";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UnsavedChangesGuard } from "@/components/unsaved-changes-guard";
import {
  type EmailInUse,
  emailsInUse,
  type EmailKey,
  variablesOf,
} from "@/lib/emails/email-templates";
import { type EmailForm as Form, useEmailForm } from "@/lib/hooks/use-email-form";
import { useIsMobile } from "@/lib/hooks/use-mobile";
import { useVariableTarget } from "@/lib/hooks/use-variable-target";
import { ADMIN_ROUTES } from "@/lib/routes";

export function EmailEditor({ emailKey }: { emailKey: EmailKey }) {
  const query = useEmailTemplates();
  const emails = query.data && emailsInUse(query.data);
  const email = emails?.find(({ key }) => key === emailKey);

  if (query.isPending) return <EmailEditorSkeleton />;

  return (
    <div className="flex min-h-full flex-col xl:h-full">
      {!email && <EditorHeader />}
      <LoadedContent name="the email" query={query}>
        {emails && email && <EmailForm key={emailKey} email={email} emails={emails} />}
      </LoadedContent>
    </div>
  );
}

export function EmailEditorSkeleton() {
  return (
    <div className="flex min-h-full flex-col">
      <EditorHeader />
      <div className="p-4 md:p-6">
        <LateSkeleton label="Loading the email">
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="flex flex-col gap-6">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
            <Skeleton className="hidden h-160 xl:block" />
          </div>
        </LateSkeleton>
      </div>
    </div>
  );
}

function EditorHeader({ children }: { children?: ReactNode }) {
  return (
    <header
      aria-label="Page header"
      className="bg-background sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b px-4 py-2 md:min-h-16"
    >
      <Button asChild variant="ghost" size="icon">
        <Link href={ADMIN_ROUTES.emails} aria-label="Back to emails">
          <ArrowLeft />
        </Link>
      </Button>
      {children}
    </header>
  );
}

function DiscardChanges({ isSaving, onDiscard }: { isSaving: boolean; onDiscard: () => void }) {
  const [isAsking, setIsAsking] = useState(false);

  return (
    <>
      <Button
        variant="link"
        className="h-6 p-0 text-xs"
        disabled={isSaving}
        onClick={() => setIsAsking(true)}
      >
        Discard changes
      </Button>
      {isAsking && (
        <ConfirmDialog
          title="Discard your changes?"
          verb="Discard"
          onClose={() => setIsAsking(false)}
          onConfirm={onDiscard}
        >
          The email goes back to its last saved version. The changes that you did not save are lost.
        </ConfirmDialog>
      )}
    </>
  );
}

function EmailTitle({ email, form }: { email: EmailInUse; form: Form }) {
  const title = useRef<HTMLHeadingElement>(null);

  function discard() {
    form.loadLatest();
    requestAnimationFrame(() => title.current?.focus());
  }

  return (
    <div className="min-w-0 flex-1">
      <h1
        ref={title}
        tabIndex={-1}
        className="text-base leading-tight font-semibold tracking-normal wrap-anywhere outline-none"
      >
        {form.written.name.trim() || "No name"}
      </h1>
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
        {form.isDirty ? (
          <>
            {form.hasNewerVersion ? "Another admin saved a newer version" : "Not saved yet"}
            <DiscardChanges isSaving={form.isSaving} onDiscard={discard} />
          </>
        ) : (
          <LastEdit lastEdit={email.lastEdit} />
        )}
        {email.hasError && <NotInUseBadge />}
      </div>
    </div>
  );
}

const FIELD_LABELS = { subject: "Subject", body: "Text", button_label: "Text of the button" };
const SIDEBAR_ID = "email-sidebar";
const HIDDEN_ON_A_PHONE = "max-md:data-[state=inactive]:hidden";

function SidebarButton({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="hidden xl:inline-flex"
      aria-label="List of emails"
      aria-expanded={isOpen}
      aria-controls={isOpen ? SIDEBAR_ID : undefined}
      onClick={onToggle}
    >
      <PanelLeft />
    </Button>
  );
}

function EmailForm({ email, emails }: { email: EmailInUse; emails: readonly EmailInUse[] }) {
  const form = useEmailForm(email);
  const target = useVariableTarget();
  const isPhone = useIsMobile();
  const [hasSidebar, setHasSidebar] = useState(true);
  const [isAskingToLeave, setIsAskingToLeave] = useState(false);
  const panel = isPhone
    ? {}
    : { role: undefined, tabIndex: undefined, "aria-labelledby": undefined };

  return (
    <Tabs defaultValue="edit" className="min-h-0 flex-1 gap-0">
      <EditorHeader>
        <EmailSheet emails={emails} openKey={email.key} isPaused={isAskingToLeave} />
        <SidebarButton isOpen={hasSidebar} onToggle={() => setHasSidebar(!hasSidebar)} />
        <EmailTitle email={email} form={form} />
        <ConnectionNotice className="max-md:order-last max-md:w-full" />
        <div className="flex items-center gap-2 max-md:w-full max-md:justify-between">
          <TabsList className="md:hidden">
            <TabsTrigger value="edit">Edit</TabsTrigger>
            <TabsTrigger value="preview">Preview</TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2">
            <EmailHistory email={email} form={form} onRestore={form.change} />
            <Button onClick={form.save} disabled={!form.canSave || form.conflict.open}>
              {form.isSaving ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      </EditorHeader>
      {form.message && (
        <div className="px-4 pt-4 md:px-6">
          <FormAlert message={form.message} />
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        {hasSidebar && <EmailSidebar id={SIDEBAR_ID} emails={emails} openKey={email.key} />}
        <div className="grid min-w-0 flex-1 content-start xl:grid-cols-[minmax(0,1fr)_minmax(37.5625rem,1fr)] xl:content-stretch">
          <TabsContent
            {...panel}
            value="edit"
            forceMount
            className={cn(
              "mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-6 p-4 md:p-6 xl:min-h-0 xl:overflow-y-auto",
              HIDDEN_ON_A_PHONE,
            )}
          >
            <EmailFields
              emailKey={email.key}
              form={form}
              target={target}
              picker={
                <VariableButton
                  variables={variablesOf(email.key, target.field)}
                  into={FIELD_LABELS[target.field]}
                  onPick={target.insert}
                />
              }
            />
          </TabsContent>
          <TabsContent
            {...panel}
            value="preview"
            forceMount
            className={cn("min-w-0 xl:min-h-0 xl:border-l", HIDDEN_ON_A_PHONE)}
          >
            <EmailPreview emailKey={email.key} content={form.valid} />
          </TabsContent>
        </div>
      </div>
      <ConflictDialog
        title="Another admin edited this email"
        {...form.conflict}
        onLoadLatest={form.loadLatest}
      />
      <UnsavedChangesGuard isDirty={form.isDirty} onAsking={setIsAskingToLeave} />
    </Tabs>
  );
}
