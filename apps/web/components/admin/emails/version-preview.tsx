"use client";

import { useRef } from "react";
import { ErrorState } from "@/components/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { EmailKey, EmailText } from "@/lib/emails/email-templates";
import { useEmailPreview } from "@/lib/hooks/use-email-preview";

interface VersionPreviewProps {
  emailKey: EmailKey;
  text: EmailText | null;
  height: number | undefined;
  onMeasure: (height: number) => void;
}

export function VersionPreview({ emailKey, text, height, onMeasure }: VersionPreviewProps) {
  const { html, failure, isRefused, retry } = useEmailPreview(emailKey, text);
  const frame = useRef<HTMLIFrameElement>(null);

  function measureTheEmail() {
    const { contentDocument, contentWindow } = frame.current ?? {};
    if (!contentDocument || !contentWindow) return;
    const measure = () => onMeasure(contentDocument.body.offsetHeight);
    contentWindow.addEventListener("resize", measure);
    measure();
  }

  if (failure) {
    return (
      <div className="p-4" style={{ minHeight: height }}>
        <ErrorState
          title={isRefused ? "Has an error" : "Could not load the preview"}
          description={failure}
          onRetry={isRefused ? undefined : retry}
        />
      </div>
    );
  }
  if (!html) {
    return (
      <div className="bg-background h-140 p-4" style={{ height }}>
        <Skeleton className="size-full" />
      </div>
    );
  }
  return (
    <iframe
      ref={frame}
      title="Preview of this version"
      sandbox="allow-same-origin"
      tabIndex={-1}
      srcDoc={html}
      onLoad={measureTheEmail}
      style={{ height }}
      className="pointer-events-none block h-140 w-full"
    />
  );
}
