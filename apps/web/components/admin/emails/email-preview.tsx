"use client";

import { useEffect, useRef, useState } from "react";
import {
  type Device,
  DeviceFrame,
  DeviceSwitch,
  useDevice,
} from "@/components/admin/emails/device-frame";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { EmailContent, EmailKey } from "@/lib/emails/email-templates";
import { useEmailPreview } from "@/lib/hooks/use-email-preview";

interface EmailPreviewProps {
  emailKey: EmailKey;
  content: EmailContent | null;
}

function replaceTheEmail({ contentDocument, contentWindow }: HTMLIFrameElement, html: string) {
  if (!contentDocument || !contentWindow) return;
  const { scrollX, scrollY } = contentWindow;
  const next = new DOMParser().parseFromString(html, "text/html");
  contentDocument.replaceChild(next.documentElement, contentDocument.documentElement);
  contentWindow.scrollTo(scrollX, scrollY);
}

function PreviewFrame({ html, device }: { html: string; device: Device }) {
  const [firstHtml] = useState(html);
  const frame = useRef<HTMLIFrameElement>(null);
  const htmlInFrame = useRef<string | null>(null);

  function showLatest() {
    const isLoaded = htmlInFrame.current !== null;
    if (!frame.current || !isLoaded || htmlInFrame.current === html) return;
    replaceTheEmail(frame.current, html);
    htmlInFrame.current = html;
  }

  useEffect(showLatest);

  return (
    <DeviceFrame
      ref={frame}
      device={device}
      title="Preview of the email"
      srcDoc={firstHtml}
      onLoad={() => {
        htmlInFrame.current = firstHtml;
        showLatest();
      }}
    />
  );
}

export function EmailPreview({ emailKey, content }: EmailPreviewProps) {
  const { html, problem } = useEmailPreview(emailKey, content);
  const [device, setDevice] = useDevice();
  const notice = content ? problem?.message : "Fix the errors to update the preview.";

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
        {content && problem?.retry && (
          <Button variant="outline" size="sm" onClick={problem.retry}>
            Try again
          </Button>
        )}
      </div>
      {html ? (
        <div className="flex h-160 flex-col xl:h-auto xl:min-h-0 xl:flex-1">
          <PreviewFrame html={html} device={device} />
        </div>
      ) : (
        !notice && <Skeleton className="h-160 w-full" />
      )}
    </section>
  );
}
