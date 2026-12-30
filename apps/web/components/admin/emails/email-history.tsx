"use client";

import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, History, X } from "lucide-react";
import { useEmailVersion } from "@repo/hooks";
import { cn } from "@repo/utils";
import { type Device, DeviceSwitch, useDevice } from "@/components/admin/emails/email-frame";
import {
  useVersionChoice,
  type VersionChoice,
  VersionList,
} from "@/components/admin/emails/version-list";
import { VersionPreview } from "@/components/admin/emails/version-preview";
import { ConnectionNotice } from "@/components/connection-notice";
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
import { toast } from "@/components/ui/sonner";
import { LocalDateTime } from "@/components/viewer-time";
import {
  type EmailInUse,
  emailTemplate,
  type EmailText,
  ORIGINAL_VERSION,
} from "@/lib/emails/email-templates";
import { type EmailForm, SAVED_TOAST } from "@/lib/hooks/use-email-form";

interface EmailHistoryProps {
  email: EmailInUse;
  form: Pick<EmailForm, "holds" | "isDirty" | "isSaving">;
  onRestore: (text: EmailText) => void;
}

export function EmailHistory({ email, form, onRestore }: EmailHistoryProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const choice = useVersionChoice(email);
  const [device, setDevice] = useDevice();
  const [unconfirmed, setUnconfirmed] = useState<EmailText | null>(null);

  function restore(text: EmailText) {
    onRestore(text);
    setUnconfirmed(null);
    setIsOpen(false);
  }

  return (
    <>
      <Dialog
        open={isOpen && !unconfirmed}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (!open) return;
          choice.startOver();
          toast.dismiss(SAVED_TOAST);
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
          className="top-1/2 flex max-h-dvh flex-col gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none sm:max-h-[calc(100dvh-2rem)] sm:max-w-[min(62rem,calc(100%-2rem))]"
        >
          <HistoryHeader name={email.written.name} choice={choice}>
            <DeviceSwitch device={device} onChange={setDevice} />
          </HistoryHeader>
          <VersionChooser
            email={email}
            form={form}
            device={device}
            choice={choice}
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

interface HistoryHeaderProps {
  name: string;
  choice: VersionChoice;
  children: ReactNode;
}

function HistoryHeader({ name, choice, children }: HistoryHeaderProps) {
  const { isOpen, savedAt, backToList } = choice;

  function goBack({ currentTarget }: MouseEvent) {
    const dialog = currentTarget.closest("[role=dialog]");
    flushSync(backToList);
    dialog?.querySelector<HTMLElement>("[aria-label=Versions] [aria-pressed=true]")?.focus();
  }

  return (
    <DialogHeader className="shrink-0 flex-row items-center gap-3 border-b px-4 py-4 sm:px-6 sm:py-5">
      {isOpen && (
        <Button
          variant="ghost"
          size="icon-sm"
          autoFocus
          className="sm:hidden"
          aria-label="Back to the versions"
          onClick={goBack}
        >
          <ArrowLeft />
        </Button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <DialogTitle>Version history</DialogTitle>
        <DialogDescription className="text-foreground">
          <span className={cn(isOpen && "max-sm:hidden")}>{name}</span>
          {isOpen && (
            <span className="sm:hidden">
              {savedAt ? <LocalDateTime iso={savedAt} /> : "Original"}
            </span>
          )}
        </DialogDescription>
      </div>
      <ConnectionNotice />
      <div className="flex max-sm:hidden">{children}</div>
      <DialogClose asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Close">
          <X />
        </Button>
      </DialogClose>
    </DialogHeader>
  );
}

interface VersionChooserProps extends EmailHistoryProps {
  device: Device;
  choice: VersionChoice;
}

function VersionChooser({ email, form, device, choice, onRestore }: VersionChooserProps) {
  const { version } = choice;
  const isOriginal = version === ORIGINAL_VERSION;
  const query = useEmailVersion(email.key, version);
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
      <div className="flex min-h-0 flex-col max-sm:flex-1 sm:grid sm:shrink sm:basis-170 sm:grid-cols-[minmax(0,1fr)_13rem] sm:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_18rem]">
        <VersionList email={email} choice={choice} />
        <div
          key={version}
          role="region"
          aria-label="Preview of the version"
          tabIndex={0}
          className={cn(
            "focus-visible:ring-ring flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-inset sm:col-start-1 sm:row-start-1",
            !choice.isOpen && "max-sm:hidden",
            query.isError && !text && "p-4 sm:px-6",
          )}
        >
          <LoadedContent name="this version" query={query}>
            <VersionPreview emailKey={email.key} text={text} device={device} />
          </LoadedContent>
        </div>
      </div>
      <DialogFooter
        className={cn(
          "shrink-0 items-center border-t px-4 py-3 max-sm:flex-col sm:justify-between sm:px-6",
          !choice.isOpen && "max-sm:hidden",
        )}
      >
        <p className="text-muted-foreground text-sm max-sm:w-full" aria-live="polite">
          {hint()}
        </p>
        <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
          <DialogClose asChild>
            <Button variant="outline" className="max-sm:hidden">
              Cancel
            </Button>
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
