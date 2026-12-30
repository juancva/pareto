"use client";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { EmailContent, EmailKey } from "@/lib/emails/email-templates";
import { useEmailPreview } from "@/lib/hooks/use-email-preview";

interface EmailPreviewProps {
  emailKey: EmailKey;
  content: EmailContent | null;
}

export function EmailPreview({ emailKey, content }: EmailPreviewProps) {
  const { html, failure, retry } = useEmailPreview(emailKey, content);
  const notice = content ? failure : "Fix the errors to update the preview.";

  return (
    <section aria-labelledby="email-preview-title" className="flex min-w-0 flex-col gap-2">
      <h2 id="email-preview-title" className="text-sm font-medium">
        Preview
      </h2>
      <div role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
        {notice}
        {content && failure && (
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        )}
      </div>
      {html ? (
        <iframe
          title="Preview of the email"
          sandbox=""
          srcDoc={html}
          className="bg-background h-160 w-full rounded-md border"
        />
      ) : (
        !notice && <Skeleton className="h-160 w-full" />
      )}
    </section>
  );
}
