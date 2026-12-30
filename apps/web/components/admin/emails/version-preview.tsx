"use client";

import { useRef } from "react";
import { type Device, DeviceFrame, widthOf } from "@/components/admin/emails/device-frame";
import { ErrorState } from "@/components/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { EmailKey, EmailText } from "@/lib/emails/email-templates";
import { useEmailPreview } from "@/lib/hooks/use-email-preview";

interface VersionPreviewProps {
  emailKey: EmailKey;
  text: EmailText | null;
  device: Device;
  height: number | undefined;
  onMeasure: (width: number, height: number) => void;
}

export function VersionPreview({
  emailKey,
  text,
  device,
  height = 560,
  onMeasure,
}: VersionPreviewProps) {
  const { html, problem } = useEmailPreview(emailKey, text);
  const frame = useRef<HTMLIFrameElement>(null);

  function measureTheEmail() {
    const { contentDocument, contentWindow } = frame.current ?? {};
    if (!contentDocument || !contentWindow) return;
    const { body } = contentDocument;
    new ResizeObserver(() => onMeasure(contentWindow.innerWidth, body.offsetHeight)).observe(body);
  }

  if (problem) {
    return (
      <div style={{ minHeight: height }}>
        <ErrorState
          title={problem.retry ? "Could not load the preview" : "Has an error"}
          description={problem.message}
          onRetry={problem.retry}
        />
      </div>
    );
  }
  if (!html) {
    return (
      <div className="mx-auto max-w-full" style={{ height, width: widthOf(device) }}>
        <Skeleton className="size-full" />
      </div>
    );
  }
  return (
    <DeviceFrame
      key={html}
      ref={frame}
      device={device}
      height={height}
      title="Preview of this version"
      tabIndex={-1}
      srcDoc={html}
      onLoad={measureTheEmail}
      className="pointer-events-none"
    />
  );
}
