"use client";

import { useLegalPages } from "@repo/hooks";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { LateSkeleton } from "@/components/late-skeleton";
import { LoadedContent } from "@/components/loaded-content";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DEFAULT_LEGAL_SLUG,
  findLegalSlug,
  LEGAL_PAGES,
  LEGAL_SLUGS,
  type LegalSlug,
} from "@/lib/legal/legal-pages";
import { LEGAL_SUBTAB_PARAM } from "@/lib/routes";

export function LegalEditorSkeleton({ label }: { label: string }) {
  return (
    <LateSkeleton label={label}>
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-64 w-full" />
    </LateSkeleton>
  );
}

function LegalSubtabPanel({ slug }: { slug: LegalSlug }) {
  const query = useLegalPages();
  const { title } = LEGAL_PAGES[slug];

  if (query.isPending) return <LegalEditorSkeleton label={`Loading ${title}`} />;

  const page = query.data?.find((saved) => saved.slug === slug);
  return (
    <LoadedContent name={title} query={query}>
      <LegalPageEditor
        slug={slug}
        initialContent={page?.contentHtml ?? ""}
        updatedAt={page?.updatedAt ?? null}
      />
    </LoadedContent>
  );
}

export function LegalTabContent() {
  const [subtab, setSubtab] = useQueryState(
    LEGAL_SUBTAB_PARAM,
    parseAsStringLiteral(LEGAL_SLUGS)
      .withDefault(DEFAULT_LEGAL_SLUG)
      .withOptions({ clearOnDefault: true }),
  );

  return (
    <TabsContent value="legal" className="flex flex-col gap-6">
      <Tabs
        value={subtab}
        onValueChange={(value) => setSubtab(findLegalSlug(value) ?? null)}
        className="gap-6"
      >
        <TabsList
          variant="line"
          aria-label="Legal pages"
          className="border-border-divider w-full justify-start border-b"
        >
          {LEGAL_SLUGS.map((slug) => (
            <TabsTrigger
              key={slug}
              value={slug}
              className="flex-none data-active:border-transparent data-active:bg-transparent"
            >
              {LEGAL_PAGES[slug].title}
            </TabsTrigger>
          ))}
        </TabsList>

        {LEGAL_SLUGS.map((slug) => (
          <TabsContent key={slug} value={slug}>
            <LegalSubtabPanel slug={slug} />
          </TabsContent>
        ))}
      </Tabs>
    </TabsContent>
  );
}
