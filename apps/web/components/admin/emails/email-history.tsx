"use client";

import { useRef, useState } from "react";
import { History, X } from "lucide-react";
import { useEmailVersion } from "@repo/hooks";
import { type Device, DeviceSwitch, useDevice } from "@/components/admin/emails/device-frame";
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
  linkAsWritten,
  ORIGINAL_VERSION,
} from "@/lib/emails/email-templates";
import type { useEmailForm } from "@/lib/hooks/use-email-form";

interface EmailHistoryProps {
  email: EmailInUse;
  form: ReturnType<typeof useEmailForm>;
}

export function EmailHistory({ email, form }: EmailHistoryProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [device, setDevice] = useDevice();
  const [unconfirmed, setUnconfirmed] = useState<EmailText | null>(null);

  function restore(text: EmailText) {
    form.change(text);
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
        <DialogContent
          showCloseButton={false}
          className="top-1/2 flex max-h-[calc(100dvh-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(62rem,calc(100%-2rem))]"
        >
          <DialogHeader className="shrink-0 flex-row flex-wrap items-center gap-3 border-b px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <DialogTitle>Version history</DialogTitle>
              <DialogDescription className="text-foreground">
                {email.written.name}
              </DialogDescription>
            </div>
            <div className="flex max-sm:order-last max-sm:w-full">
              <DeviceSwitch device={device} onChange={setDevice} />
            </div>
            <DialogClose asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close">
                <X />
              </Button>
            </DialogClose>
          </DialogHeader>
          <VersionChooser
            email={email}
            form={form}
            device={device}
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
  device: Device;
  version: number;
  onPick: (version: number) => void;
  onRestore: (text: EmailText) => void;
}

function VersionFields({ text }: { text: EmailText }) {
  return (
    <dl className="grid gap-2 border-b px-4 py-4 sm:px-6">
      <div className="grid gap-1">
        <dt className="text-muted-foreground text-xs">Subject</dt>
        <dd className="text-lg leading-snug font-semibold wrap-anywhere">{text.subject}</dd>
      </div>
      {text.button_url && (
        <div className="flex flex-wrap gap-x-2 text-sm">
          <dt className="text-muted-foreground">Link of the button</dt>
          <dd className="wrap-anywhere">{linkAsWritten(text.button_url)}</dd>
        </div>
      )}
    </dl>
  );
}

function VersionChooser({ email, form, device, version, onPick, onRestore }: VersionChooserProps) {
  const isOriginal = version === ORIGINAL_VERSION;
  const query = useEmailVersion(email.key, version, { enabled: !isOriginal });
  const { original } = emailTemplate(email.key);
  const text = isOriginal ? original : query.data && (query.data.edited ?? original);
  const isInEditor = text !== undefined && form.holds(text);

  function hint() {
    if (isInEditor) {
      return version === email.versionInUse
        ? "This version is in use."
        : "The editor already has this text.";
    }
    if (form.isDirty) return "It replaces the changes you have not saved.";
    return "It goes to the editor. Nothing changes until you save.";
  }

  return (
    <>
      <div className="flex min-h-0 shrink basis-170 flex-col max-lg:overflow-y-auto lg:grid lg:grid-cols-[1fr_18rem] lg:grid-rows-[minmax(0,1fr)]">
        <VersionList email={email} version={version} onPick={onPick} />
        <div
          key={version}
          role="region"
          aria-label="Preview of the version"
          tabIndex={0}
          className="focus-visible:ring-ring min-h-0 min-w-0 flex-1 overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-inset max-lg:min-h-60 max-lg:border-t lg:col-start-1 lg:row-start-1"
        >
          {text && <VersionFields text={text} />}
          <LoadedContent name="this version" query={query}>
            <VersionPreview emailKey={email.key} text={text ?? null} device={device} />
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
          <Button
            disabled={!text || isInEditor || form.isSaving}
            onClick={() => text && onRestore(text)}
          >
            Restore this version
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
