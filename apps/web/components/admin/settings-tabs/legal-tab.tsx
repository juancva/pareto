"use client";

import { parseAsStringLiteral, useQueryState } from "nuqs";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { LegalPageLoader } from "@/components/admin/settings-tabs/legal-page-loader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSaveLegalPage } from "@/lib/hooks/use-save-legal-page";
import { findLegalSlug, LEGAL_PAGES, LEGAL_SLUGS, type LegalSlug } from "@/lib/legal/legal-pages";

function LegalSubtabPanel({ slug }: { slug: LegalSlug }) {
  const saveLegalPage = useSaveLegalPage();
  return (
    <LegalPageLoader slug={slug}>
      {(page) => (
        <LegalPageEditor
          slug={slug}
          initialContent={page.contentHtml}
          updatedAt={page.updatedAt}
          onSave={saveLegalPage}
        />
      )}
    </LegalPageLoader>
  );
}

export function LegalTabContent() {
  const [subtab, setSubtab] = useQueryState(
    "subtab",
    parseAsStringLiteral(LEGAL_SLUGS).withDefault("terms").withOptions({ clearOnDefault: true }),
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
