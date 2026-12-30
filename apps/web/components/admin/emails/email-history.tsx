"use client";

import { useRef, useState } from "react";
import { History } from "lucide-react";
import { useEmailVersion } from "@repo/hooks";
import { VersionList } from "@/components/admin/emails/version-list";
import { VersionPreview } from "@/components/admin/emails/version-preview";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadedContent } from "@/components/loaded-content";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  type EmailInUse,
  emailTemplate,
  type EmailText,
  ORIGINAL_VERSION,
} from "@/lib/emails/email-templates";
import type { useEmailForm } from "@/lib/hooks/use-email-form";

const NO_CHANGE = { isPending: false, error: null };

interface EmailHistoryProps {
  email: EmailInUse;
  form: ReturnType<typeof useEmailForm>;
}

export function EmailHistory({ email, form }: EmailHistoryProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<EmailText | null>(null);

  function restore(text: EmailText) {
    form.restore(text);
    setUnconfirmed(null);
    setIsOpen(false);
  }

  return (
    <>
      <Dialog
        open={isOpen && !unconfirmed}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (open) setPicked(null);
        }}
      >
        <DialogTrigger asChild>
          <Button ref={trigger} variant="ghost">
            <History data-icon="inline-start" />
            History
          </Button>
        </DialogTrigger>
        <DialogContent className="top-1/2 flex max-h-[calc(100dvh-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(60rem,calc(100%-2rem))]">
          <DialogHeader className="shrink-0 flex-row flex-wrap items-baseline gap-x-2 gap-y-1 border-b px-4 py-5 pr-14 sm:px-6">
            <DialogTitle>Version history</DialogTitle>
            <DialogDescription>{email.written.name}</DialogDescription>
          </DialogHeader>
          <VersionChooser
            email={email}
            form={form}
            version={picked ?? email.version}
            onPick={setPicked}
            onRestore={form.isDirty ? setUnconfirmed : restore}
          />
        </DialogContent>
      </Dialog>
      {unconfirmed && (
        <ConfirmDialog
          title="Replace your unsaved changes?"
          verb="Replace"
          change={NO_CHANGE}
          onClose={() => setUnconfirmed(null)}
          onConfirm={() => {
            restore(unconfirmed);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        >
          The version you chose replaces the subject, the text and the button in the editor. The
          changes that you did not save are lost.
        </ConfirmDialog>
      )}
    </>
  );
}

interface VersionChooserProps extends EmailHistoryProps {
  version: number;
  onPick: (version: number) => void;
  onRestore: (text: EmailText) => void;
}

function VersionChooser({ email, form, version, onPick, onRestore }: VersionChooserProps) {
  const isOriginal = version === ORIGINAL_VERSION;
  const query = useEmailVersion(email.key, version, { enabled: !isOriginal });
  const [tallest, setTallest] = useState<number>();
  const keepTallest = (height: number) => setTallest((known = 0) => Math.max(known, height));
  const { original } = emailTemplate(email.key);
  const text = isOriginal ? original : query.data && (query.data.edited ?? original);
  const isInEditor = text !== undefined && form.holds(text);

  function hint() {
    if (isInEditor) {
      return version === email.version
        ? "This version is in use."
        : "The editor already has this text.";
    }
    if (form.isDirty) return "It replaces the changes you have not saved.";
    return "It goes to the editor. Nothing changes until you save.";
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[1fr_18rem] md:grid-rows-[minmax(0,1fr)]">
        <VersionList email={email} version={version} onPick={onPick} />
        <div
          role="region"
          aria-label="Preview of the version"
          tabIndex={0}
          className="bg-muted focus-visible:ring-ring min-h-0 min-w-0 flex-1 overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-inset max-md:border-t md:col-start-1 md:row-start-1 md:min-h-80"
        >
          <LoadedContent name="this version" query={query}>
            <VersionPreview
              key={version}
              emailKey={email.key}
              text={text ?? null}
              height={tallest}
              onMeasure={keepTallest}
            />
          </LoadedContent>
        </div>
      </div>
      <DialogFooter className="shrink-0 items-center border-t px-4 py-3 max-sm:flex-col sm:justify-between sm:px-6">
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {hint()}
        </p>
        <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button disabled={!text || isInEditor} onClick={() => text && onRestore(text)}>
            Restore this version
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
