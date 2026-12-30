import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@repo/utils";

import { type EmailInUse, type EmailKey, emailTemplate } from "@/lib/emails/email-templates";
import { emailEditorPath } from "@/lib/routes";

interface EmailSidebarProps {
  id: string;
  emails: readonly EmailInUse[];
  openKey: EmailKey;
  children: ReactNode;
}

export function EmailSidebar({ id, emails, openKey, children }: EmailSidebarProps) {
  const categories = [...new Set(emails.map(({ key }) => emailTemplate(key).category))];

  return (
    <aside
      id={id}
      aria-label="Variables and emails"
      className="hidden w-60 shrink-0 flex-col overflow-y-auto border-r xl:flex"
    >
      <div className="border-b px-3 py-6">{children}</div>
      <nav aria-label="Emails" className="flex flex-col gap-5 p-3">
        {categories.map((category) => (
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
    </aside>
  );
}
