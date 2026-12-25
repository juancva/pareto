"use client";

import type { ReactNode } from "react";
import { errorText } from "@repo/db/errors";
import { useLegalPages, type LegalPage } from "@repo/hooks";
import { ErrorState } from "@/components/error-state";
import { Skeleton } from "@/components/ui/skeleton";

const PAGE_NAMES = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
} as const;

type SavedLegalPage = Pick<LegalPage, "contentHtml"> & { updatedAt: string | null };

const NOT_WRITTEN_YET: SavedLegalPage = { contentHtml: "", updatedAt: null };

interface LegalPageLoaderProps {
  slug: keyof typeof PAGE_NAMES;
  children: (page: SavedLegalPage) => ReactNode;
}

export function LegalPageLoader({ slug, children }: LegalPageLoaderProps) {
  const { data: pages, error, isPending, refetch } = useLegalPages();
  const name = PAGE_NAMES[slug];

  if (isPending) {
    return (
      <div role="status" aria-label={`Loading ${name}`} className="flex flex-col gap-4">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (!pages) {
    return (
      <ErrorState
        title={`Could not load ${name}`}
        description={errorText(error)}
        onRetry={() => refetch()}
      />
    );
  }

  return children(pages.find((page) => page.slug === slug) ?? NOT_WRITTEN_YET);
}
