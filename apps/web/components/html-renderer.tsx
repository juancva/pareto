"use client";

import { sanitizeHtml } from "@/lib/sanitize-html";
import { cn } from "@blueprint/utils";

type HtmlRendererProps = {
  html: string;
  className?: string;
};

export function HtmlRenderer({ html, className }: HtmlRendererProps) {
  return (
    <div
      className={cn("prose prose-sm dark:prose-invert max-w-none", className)}
      dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
    />
  );
}
