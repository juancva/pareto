"use client";

import type { ReactNode } from "react";
import { errorText } from "@repo/db/errors";
import { useLegalPages, type LegalPage } from "@repo/hooks";
import { ErrorState } from "@/components/error-state";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const PAGE_NAMES = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
} as const;

interface LegalPageLoaderProps {
  slug: keyof typeof PAGE_NAMES;
  children: (page: LegalPage) => ReactNode;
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

  const page = pages.find((candidate) => candidate.slug === slug);
  return page ? children(page) : <LegalPageMissing name={name} />;
}

function LegalPageMissing({ name }: { name: string }) {
  return (
    <Card className="py-0">
      <CardContent className="py-8 text-center">
        <p className="text-muted-foreground text-sm">
          No {name} content found. Check that the database seed ran correctly, or contact an
          administrator.
        </p>
      </CardContent>
    </Card>
  );
}
