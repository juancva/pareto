import { useState, type ReactNode } from "react";
import Link from "next/link";
import { PanelLeft } from "lucide-react";
import { cn } from "@repo/utils";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  EMAIL_CATEGORIES,
  type EmailInUse,
  type EmailKey,
  emailTemplate,
} from "@/lib/emails/email-templates";
import { emailEditorPath } from "@/lib/routes";

interface EmailNavProps {
  emails: readonly EmailInUse[];
  openKey: EmailKey;
  onPick?: () => void;
}

function EmailNav({ emails, openKey, onPick }: EmailNavProps) {
  return (
    <nav aria-label="Emails" className="flex flex-col gap-5 p-3">
      {EMAIL_CATEGORIES.map((category) => (
        <div key={category} className="flex flex-col gap-1">
          <h2 className="text-muted-foreground px-2 text-xs font-medium tracking-normal">
            {category}
          </h2>
          {emails
            .filter(({ key }) => emailTemplate(key).category === category)
            .map(({ key, written }) => (
              <Link
                key={key}
                href={emailEditorPath(key)}
                onClick={onPick}
                aria-current={key === openKey ? "page" : undefined}
                className={cn(
                  "hover:bg-muted focus-visible:ring-ring/50 flex min-h-9 items-center rounded-md px-2 text-sm wrap-anywhere outline-none focus-visible:ring-[3px] pointer-coarse:min-h-11",
                  key === openKey && "bg-muted font-medium",
                )}
              >
                {written.name}
              </Link>
            ))}
        </div>
      ))}
    </nav>
  );
}

interface EmailSheetProps extends Omit<EmailNavProps, "onPick"> {
  isPaused: boolean;
}

export function EmailSheet({ isPaused, ...emails }: EmailSheetProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Sheet open={isOpen && !isPaused} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="xl:hidden" aria-label="Emails">
          <PanelLeft />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="overflow-y-auto duration-100">
        <SheetHeader>
          <SheetTitle>Emails</SheetTitle>
          <SheetDescription className="sr-only">Pick the email to edit.</SheetDescription>
        </SheetHeader>
        <EmailNav {...emails} onPick={() => setIsOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

interface EmailSidebarProps extends Omit<EmailNavProps, "onPick"> {
  id: string;
  children: ReactNode;
}

export function EmailSidebar({ id, emails, openKey, children }: EmailSidebarProps) {
  return (
    <aside
      id={id}
      aria-label="Variables and emails"
      className="hidden w-60 shrink-0 flex-col overflow-y-auto border-r xl:flex"
    >
      <div className="border-b px-3 py-6">{children}</div>
      <EmailNav emails={emails} openKey={openKey} />
    </aside>
  );
}
