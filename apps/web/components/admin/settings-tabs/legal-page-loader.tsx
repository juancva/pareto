"use client";

import type { ReactNode } from "react";
import { useLegalPages, type LegalPage } from "@repo/hooks";
import { LoadedContent } from "@/components/loaded-content";
import { Skeleton } from "@/components/ui/skeleton";
import { LEGAL_PAGES, type LegalSlug } from "@/lib/legal/legal-pages";

type SavedLegalPage = Pick<LegalPage, "contentHtml"> & { updatedAt: string | null };

const NOT_WRITTEN_YET: SavedLegalPage = { contentHtml: "", updatedAt: null };

interface LegalPageLoaderProps {
  slug: LegalSlug;
  children: (page: SavedLegalPage) => ReactNode;
}

export function LegalPageLoader({ slug, children }: LegalPageLoaderProps) {
  const query = useLegalPages();
  const { data: pages, isPending } = query;
  const name = LEGAL_PAGES[slug].title;

  if (isPending) {
    return (
      <div role="status" aria-label={`Loading ${name}`} className="flex flex-col gap-4">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <LoadedContent name={name} query={query}>
      {pages && children(pages.find((page) => page.slug === slug) ?? NOT_WRITTEN_YET)}
    </LoadedContent>
  );
}
