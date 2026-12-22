import { History } from "lucide-react";
import {
  cn,
  formatUpdatedAtPhrase,
  type FormatUpdatedAtPhraseOptions,
  type UpdatedAtPhraseLayout,
} from "@repo/utils";

export type LastUpdatedCaptionProps = {
  updatedAt: string | null;
  updatedByName?: string | null;
  showBy?: boolean;
  layout?: UpdatedAtPhraseLayout;
  mode?: FormatUpdatedAtPhraseOptions["mode"];
  absolutePreset?: FormatUpdatedAtPhraseOptions["absolutePreset"];
  thresholdDays?: number;
  showIcon?: boolean;
  className?: string;
};

export function LastUpdatedCaption({
  updatedAt,
  updatedByName,
  showBy = true,
  layout = "admin",
  mode = "auto",
  absolutePreset = "datetime",
  thresholdDays,
  showIcon = true,
  className,
}: LastUpdatedCaptionProps) {
  const phrase = formatUpdatedAtPhrase(updatedAt, {
    mode,
    absolutePreset,
    updatedBy: showBy ? updatedByName : undefined,
    thresholdDays,
    layout,
  });

  return (
    <p className={cn("text-muted-foreground flex items-center gap-1.5 text-xs", className)}>
      {showIcon ? <History className="size-3.5 shrink-0 opacity-80" aria-hidden /> : null}
      <span>{phrase ?? "Not yet saved."}</span>
    </p>
  );
}
