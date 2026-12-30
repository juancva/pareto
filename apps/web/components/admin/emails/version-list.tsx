"use client";

import { type ReactNode, useState } from "react";
import { useEmailHistory } from "@repo/hooks";
import { cn } from "@repo/utils";
import { LoadedContent } from "@/components/loaded-content";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LocalDateTime } from "@/components/viewer-time";
import { useCursorPages } from "@/lib/data-table/use-cursor-pages";
import { authorOf, type EmailInUse, ORIGINAL_VERSION } from "@/lib/emails/email-templates";

export function useVersionChoice(email: EmailInUse) {
  const pages = useCursorPages(email.key);
  const [picked, setPicked] = useState<number | null>(null);

  return {
    pages,
    version: picked ?? email.version,
    pick: setPicked,
    startOver: () => {
      pages.goToFirst();
      setPicked(null);
    },
  };
}

export type VersionChoice = ReturnType<typeof useVersionChoice>;

interface VersionListProps {
  email: EmailInUse;
  choice: VersionChoice;
}

export function VersionList({ email, choice: { pages, version, pick } }: VersionListProps) {
  const query = useEmailHistory(email.key, pages.cursor);
  const { data, isPlaceholderData } = query;
  const rowOf = (listed: number) => ({
    isInUse: listed === email.versionInUse,
    isPicked: listed === version,
    onPick: () => pick(listed),
  });

  return (
    <div className="relative shrink-0 lg:col-start-2 lg:border-l">
      <div
        role="group"
        aria-label="Versions"
        className="flex flex-col gap-0.5 overflow-y-auto p-2 max-lg:max-h-44 lg:absolute lg:inset-0"
      >
        <LoadedContent name="the versions" query={query}>
          {!data && <Skeleton className="h-12 shrink-0" />}
          {data?.data.map((saved) => (
            <VersionRow
              key={saved.version}
              {...rowOf(saved.version)}
              title={<LocalDateTime iso={saved.publishedAt} />}
            >
              {authorOf(saved)}
              {saved.isOriginal && ", with the original text"}
            </VersionRow>
          ))}
          {data && (
            <VersionRow {...rowOf(ORIGINAL_VERSION)} title="Original">
              Always today&apos;s text in code
            </VersionRow>
          )}
          {data && (pages.depth > 0 || data.hasMore) && (
            <div className="flex shrink-0 justify-between gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pages.depth === 0}
                onClick={pages.goToPrevious}
              >
                Newer
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!data.hasMore || isPlaceholderData}
                onClick={() => pages.goToNext(data.nextCursor)}
              >
                Older
              </Button>
            </div>
          )}
        </LoadedContent>
      </div>
    </div>
  );
}

interface VersionRowProps {
  title: ReactNode;
  isInUse: boolean;
  isPicked: boolean;
  onPick: () => void;
  children: ReactNode;
}

function VersionRow({ title, isInUse, isPicked, onPick, children }: VersionRowProps) {
  return (
    <button
      type="button"
      aria-pressed={isPicked}
      onClick={onPick}
      className={cn(
        "hover:bg-muted focus-visible:ring-ring grid min-h-12 shrink-0 rounded-md px-3 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset",
        isPicked && "bg-muted",
      )}
    >
      <span className="flex items-center justify-between gap-2 font-medium">
        {title}
        {isInUse && <Badge variant="secondary">In use</Badge>}
      </span>
      <span className={cn("text-xs wrap-anywhere", !isPicked && "text-muted-foreground")}>
        {children}
      </span>
    </button>
  );
}
