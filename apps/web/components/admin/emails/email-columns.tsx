"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { EmailLink } from "@/components/admin/emails/email-link";
import { LastEdit } from "@/components/admin/emails/last-edit";
import { NotInUseBadge } from "@/components/admin/emails/not-in-use-badge";
import { SendSwitch } from "@/components/admin/emails/send-switch";
import { LocalDateTime } from "@/components/viewer-time";
import { ListDetails } from "@/components/data-table/list-details";
import { type EmailInUse, emailTemplate, subjectAsSent } from "@/lib/emails/email-templates";
import { env } from "@/lib/env";

type ListedEmail = EmailInUse & { id: string };

export const LAST_EDITED_COLUMN = "last-edited";

export const EMAIL_COLUMNS: ColumnDef<ListedEmail>[] = [
  {
    id: "email",
    header: "Email",
    enableSorting: false,
    cell: ({ row: { original } }) => (
      <div className="grid justify-items-start gap-1 wrap-anywhere whitespace-normal">
        <EmailLink
          emailKey={original.key}
          className="focus-visible:after:ring-ring font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset"
        >
          {original.written.name}
        </EmailLink>
        {original.hasError && <NotInUseBadge />}
        <span className="text-muted-foreground text-xs">{emailTemplate(original.key).trigger}</span>
        {original.lastEdit && (
          <ListDetails>
            <span>
              <LastEdit lastEdit={original.lastEdit} />
            </span>
          </ListDetails>
        )}
      </div>
    ),
  },
  {
    id: "subject",
    header: "Subject",
    meta: { showsFrom: "table" },
    enableSorting: false,
    cell: ({ row: { original } }) => (
      <div className="wrap-anywhere whitespace-normal">
        {subjectAsSent(original.key, original.written.subject, env.NEXT_PUBLIC_SITE_URL)}
      </div>
    ),
  },
  {
    id: "category",
    header: "Category",
    meta: { showsFrom: "wide-table" },
    enableSorting: false,
    cell: ({ row: { original } }) => emailTemplate(original.key).category,
  },
  {
    id: LAST_EDITED_COLUMN,
    header: "Last edited",
    accessorFn: ({ lastEdit }) => lastEdit?.at,
    meta: { showsFrom: "table" },
    cell: ({ row: { original } }) => <EditedBy lastEdit={original.lastEdit} />,
  },
  {
    id: "status",
    header: () => <span className="block text-right">Status</span>,
    enableSorting: false,
    cell: ({ row: { original } }) => (
      <div className="relative z-10 flex justify-end">
        <SendSwitch email={original} />
      </div>
    ),
  },
];

function EditedBy({ lastEdit }: Pick<EmailInUse, "lastEdit">) {
  if (!lastEdit) return <LastEdit lastEdit={null} />;
  return (
    <div className="grid">
      <LocalDateTime iso={lastEdit.at} />
      <span className="text-muted-foreground max-w-48 truncate text-xs">{lastEdit.by}</span>
    </div>
  );
}
