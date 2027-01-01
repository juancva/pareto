"use client";

import { type ReactNode, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useEmailHistory } from "@repo/hooks";
import { cn } from "@repo/utils";
import { SHOWN_LATE } from "@/components/late-skeleton";
import { LoadedContent } from "@/components/loaded-content";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LocalDateTime } from "@/components/viewer-time";
import { useCursorPages } from "@/lib/data-table/use-cursor-pages";
import { authorOf, type EmailInUse, ORIGINAL_VERSION } from "@/lib/emails/email-templates";

export function useVersionChoice(email: EmailInUse) {
  const [page, onPageChange] = useState(1);
  const pages = useCursorPages(email.key, { page, onPageChange });
  const newest = { version: email.version, savedAt: email.lastEdit?.at ?? null };
  const [picked, setPicked] = useState(newest);
  const [isOpen, setIsOpen] = useState(false);

  return {
    pages,
    ...picked,
    isOpen,
    pick: (version: number, savedAt: string | null) => {
      setPicked({ version, savedAt });
      setIsOpen(true);
    },
    backToList: () => setIsOpen(false),
    startOver: () => {
      pages.goToPage(0);
      setPicked(newest);
      setIsOpen(false);
    },
  };
}

export type VersionChoice = ReturnType<typeof useVersionChoice>;

interface VersionListProps {
  email: EmailInUse;
  choice: VersionChoice;
}

export function VersionList({ email, choice: { pages, version, isOpen, pick } }: VersionListProps) {
  const query = useEmailHistory(email.key, pages.cursor);
  const { data, isPlaceholderData } = query;
  const rowOf = (listed: number, savedAt: string | null) => ({
    isInUse: listed === email.versionInUse,
    isPicked: listed === version,
    onPick: () => pick(listed, savedAt),
  });

  return (
    <div
      className={cn(
        "relative min-h-0 max-sm:flex-1 sm:col-start-2 sm:border-l",
        isOpen && "max-sm:hidden",
      )}
    >
      <div
        role="group"
        aria-label="Versions"
        className="absolute inset-0 flex flex-col gap-0.5 overflow-y-auto p-2"
      >
        <LoadedContent name="the versions" query={query}>
          {!data && (
            <div className={SHOWN_LATE}>
              <Skeleton className="h-12" />
            </div>
          )}
          {data?.data.map((saved) => (
            <VersionRow
              key={saved.version}
              {...rowOf(saved.version, saved.publishedAt)}
              title={<LocalDateTime iso={saved.publishedAt} />}
            >
              {authorOf(saved)}
              {saved.isOriginal && ", with the original text"}
            </VersionRow>
          ))}
          {data && (
            <VersionRow {...rowOf(ORIGINAL_VERSION, null)} title="Original">
              Always today&apos;s text in code
            </VersionRow>
          )}
          {data && (pages.pageIndex > 0 || data.hasMore) && (
            <div className="flex shrink-0 justify-between gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pages.pageIndex === 0}
                onClick={() => pages.goToPage(pages.pageIndex - 1)}
              >
                Newer
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!data.hasMore || isPlaceholderData}
                onClick={() => pages.goToPage(pages.pageIndex + 1, data.nextCursor)}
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
        "hover:bg-muted focus-visible:ring-ring flex min-h-12 shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset max-sm:min-h-15",
        isPicked && "sm:bg-muted",
      )}
    >
      <span className="grid min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-x-2 font-medium">
          {title}
          {isInUse && <Badge variant="outline">In use</Badge>}
        </span>
        <span
          className={cn(
            "text-muted-foreground text-xs wrap-anywhere",
            isPicked && "sm:text-foreground",
          )}
        >
          {children}
        </span>
      </span>
      <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0 sm:hidden" />
    </button>
  );
}
