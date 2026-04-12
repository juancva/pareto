import { History } from "lucide-react";
import {
  cn,
  formatUpdatedAtPhrase,
  type FormatUpdatedAtPhraseOptions,
  type UpdatedAtPhraseLayout,
} from "@blueprint/utils";

export type LastUpdatedCaptionProps = {
  updatedAt: string | null;
  updatedByName?: string | null;
  /** Whether to include the "by {name}" clause even if updatedByName is present. Default true. */
  showBy?: boolean;
  /** "admin" produces "Last updated on {date}", "public" produces "Last updated: {date}". Default "admin". */
  layout?: UpdatedAtPhraseLayout;
  mode?: FormatUpdatedAtPhraseOptions["mode"];
  absolutePreset?: FormatUpdatedAtPhraseOptions["absolutePreset"];
  thresholdDays?: number;
  showIcon?: boolean;
  className?: string;
};

/**
 * Muted caption with optional history icon: "Last updated …" or "Not yet saved."
 * Copy and formatting come from `@blueprint/utils` `formatUpdatedAtPhrase`.
 */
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
