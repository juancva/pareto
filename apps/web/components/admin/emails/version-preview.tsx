"use client";

import { type Device, EmailFrame } from "@/components/admin/emails/email-frame";
import { ErrorState } from "@/components/error-state";
import {
  type EmailKey,
  type EmailText,
  linkAsWritten,
  subjectAsSent,
} from "@/lib/emails/email-templates";
import { env } from "@/lib/env";
import { useEmailPreview } from "@/lib/hooks/use-email-preview";

interface VersionPreviewProps {
  emailKey: EmailKey;
  text: EmailText | undefined;
  device: Device;
}

export function VersionPreview({ emailKey, text, device }: VersionPreviewProps) {
  const { html, problem } = useEmailPreview(emailKey, text ?? null);

  return (
    <>
      {text && (
        <dl className="grid shrink-0 gap-2 border-b px-4 py-4 sm:px-6">
          <div className="grid gap-1">
            <dt className="text-muted-foreground text-xs">Subject</dt>
            <dd className="text-lg leading-snug font-semibold wrap-anywhere">
              {subjectAsSent(emailKey, text.subject, env.NEXT_PUBLIC_SITE_URL)}
            </dd>
          </div>
          {text.button_url && (
            <div className="flex flex-wrap gap-x-2 text-sm">
              <dt className="text-muted-foreground">Link of the button</dt>
              <dd className="wrap-anywhere">{linkAsWritten(text.button_url)}</dd>
            </div>
          )}
        </dl>
      )}
      {problem ? (
        <ErrorState
          className="m-4 sm:mx-6"
          title={problem.retry ? "Could not load the preview" : "Has an error"}
          description={problem.message}
          onRetry={problem.retry}
        />
      ) : (
        <EmailFrame html={html} device={device} title="Preview of this version" />
      )}
    </>
  );
}
