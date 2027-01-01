"use client";

import { DeviceSwitch, EmailFrame, useDevice } from "@/components/admin/emails/email-frame";
import { useConnectionRetry } from "@/components/connection-notice";
import { Button } from "@/components/ui/button";
import type { EmailContent, EmailKey } from "@/lib/emails/email-templates";
import { useEmailPreview } from "@/lib/hooks/use-email-preview";

interface EmailPreviewProps {
  emailKey: EmailKey;
  content: EmailContent | null;
}

export function EmailPreview({ emailKey, content }: EmailPreviewProps) {
  const { html, problem } = useEmailPreview(emailKey, content);
  const [device, setDevice] = useDevice();
  const isInHeader = useConnectionRetry(content && html && problem?.error, problem?.retry);
  const shown = isInHeader ? null : problem;
  const notice = content ? shown?.message : "Fix the errors to update the preview.";

  return (
    <section
      aria-labelledby="email-preview-title"
      className="mx-auto flex w-full max-w-3xl min-w-0 flex-col xl:h-full xl:max-w-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 md:px-6">
        <div>
          <h2 id="email-preview-title" className="text-sm font-medium tracking-normal">
            Preview
          </h2>
          <p className="text-muted-foreground text-xs">Example data. It changes as you write.</p>
        </div>
        <DeviceSwitch device={device} onChange={setDevice} />
      </div>
      <div
        role="status"
        className="text-muted-foreground flex items-center gap-2 px-4 py-3 text-sm empty:hidden md:px-6"
      >
        {notice}
        {content && shown?.retry && (
          <Button variant="outline" size="sm" onClick={shown.retry}>
            Try again
          </Button>
        )}
      </div>
      {(html || !notice) && (
        <div
          role="region"
          aria-label="Email"
          tabIndex={0}
          className="focus-visible:ring-ring flex flex-col outline-none focus-visible:ring-2 focus-visible:ring-inset xl:min-h-0 xl:flex-1 xl:overflow-y-auto"
        >
          <EmailFrame html={html} device={device} title="Preview of the email" />
        </div>
      )}
    </section>
  );
}
