"use client";

import { useEmailTemplates } from "@repo/hooks";
import { EmailPreview } from "@/components/admin/emails/email-preview";
import { LastEdit } from "@/components/admin/emails/last-edit";
import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { LoadedContent } from "@/components/loaded-content";
import { EmailTextEditor } from "@/components/rich-text-editor";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UnsavedChangesGuard } from "@/components/unsaved-changes-guard";
import {
  type EmailInUse,
  emailInUse,
  type EmailKey,
  variablesOf,
} from "@/lib/emails/email-templates";
import { useEmailForm } from "@/lib/hooks/use-email-form";

export function EmailEditor({ emailKey }: { emailKey: EmailKey }) {
  const query = useEmailTemplates();

  return (
    <LoadedContent name="the email" query={query}>
      {query.data ? (
        <EmailForm email={emailInUse(emailKey, query.data)} />
      ) : (
        <Skeleton className="h-160 w-full" />
      )}
    </LoadedContent>
  );
}

type Form = ReturnType<typeof useEmailForm>;

function EmailForm({ email }: { email: EmailInUse }) {
  const form = useEmailForm(email);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          <LastEdit lastEdit={email.lastEdit} />
        </p>
        <Button onClick={form.save} disabled={!form.canSave || form.conflict.open}>
          {form.isSaving ? "Saving..." : "Save"}
        </Button>
      </div>
      <FormAlert message={form.message} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <EmailFields emailKey={email.key} form={form} />
        <EmailPreview emailKey={email.key} content={form.valid} />
      </div>
      <ConflictDialog
        title="Another admin edited this email"
        {...form.conflict}
        onLoadLatest={form.loadLatest}
      />
      <UnsavedChangesGuard isDirty={form.isDirty} />
    </>
  );
}

function EmailFields({ emailKey, form }: { emailKey: EmailKey; form: Form }) {
  const { written, change, problemsOf } = form;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <TextField
        id="email-name"
        label="Template name"
        hint="Only admins see it."
        maxLength={80}
        value={written.name}
        error={written.name.trim() ? undefined : "Write a name."}
        onChange={({ target }) => change({ name: target.value })}
      />
      <TextField
        id="email-subject"
        label="Subject"
        value={written.subject}
        error={problemsOf("subject").join(" ")}
        onChange={({ target }) => change({ subject: target.value })}
      />
      <div className="grid grid-cols-1 gap-2">
        <p className="text-sm font-medium">Text</p>
        <EmailTextEditor
          label="Text of the email"
          content={written.body}
          onChange={(body) => change({ body })}
        />
        <FormAlert message={problemsOf("body").join(" ")} />
        <p className="text-muted-foreground text-xs">
          Variables you can type:{" "}
          {variablesOf(emailKey).map(({ code, label }) => (
            <span key={code} className="mr-3 inline-block">
              <code>{code}</code> {label}
            </span>
          ))}
        </p>
      </div>
      <TextField
        id="email-button-label"
        label="Text of the button"
        hint="The app creates its private link when it sends the email."
        value={written.button_label ?? ""}
        error={[...problemsOf("button_label"), ...problemsOf("button_url")].join(" ")}
        onChange={({ target }) => change({ button_label: target.value })}
      />
    </div>
  );
}
