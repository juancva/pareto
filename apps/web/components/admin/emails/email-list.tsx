"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useEmailTemplates } from "@repo/hooks";
import { LastEdit } from "@/components/admin/emails/last-edit";
import { LoadedContent } from "@/components/loaded-content";
import { Skeleton } from "@/components/ui/skeleton";
import { emailsInUse, emailTemplate } from "@/lib/emails/email-templates";
import { ADMIN_ROUTES } from "@/lib/routes";

export function EmailList() {
  const query = useEmailTemplates();

  return (
    <LoadedContent name="the emails" query={query}>
      {query.data ? (
        <ul className="divide-y rounded-md border">
          {emailsInUse(query.data).map(({ key, written, lastEdit }) => (
            <li key={key}>
              <Link
                href={`${ADMIN_ROUTES.emails}/${key}`}
                className="hover:bg-muted/50 focus-visible:ring-ring/50 flex items-center gap-4 p-4 outline-none focus-visible:ring-[3px]"
              >
                <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
                  <span className="font-medium">{written.name}</span>
                  <span className="text-sm">{written.subject}</span>
                  <span className="text-muted-foreground text-sm">
                    {emailTemplate(key).category}. {emailTemplate(key).trigger}.
                  </span>
                  <span className="text-muted-foreground text-xs">
                    <LastEdit lastEdit={lastEdit} />
                  </span>
                </span>
                <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Skeleton className="h-28 w-full" />
      )}
    </LoadedContent>
  );
}
