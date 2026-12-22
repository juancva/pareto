"use client";

import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useLegalPages } from "@repo/hooks";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSaveLegalPage } from "@/lib/hooks/use-save-legal-page";

const LEGAL_SUBTABS = ["terms", "privacy"] as const;
type LegalSubtab = (typeof LEGAL_SUBTABS)[number];

const SUBTAB_LABELS: Record<LegalSubtab, string> = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
};

function LegalPageMissingState({ slug }: { slug: LegalSubtab }) {
  return (
    <Card className="py-0">
      <CardContent className="py-8 text-center">
        <p className="text-muted-foreground text-sm">
          No {SUBTAB_LABELS[slug]} content found. Check that the database seed ran correctly, or
          contact an administrator.
        </p>
      </CardContent>
    </Card>
  );
}

function LegalSubtabPanel({ slug }: { slug: LegalSubtab }) {
  const { data: legalPages } = useLegalPages();
  const saveLegalPage = useSaveLegalPage();
  const page = legalPages?.find((candidate) => candidate.slug === slug);

  if (!page) return <LegalPageMissingState slug={slug} />;
  return (
    <LegalPageEditor
      slug={slug}
      initialContent={page.contentHtml}
      updatedAt={page.updatedAt}
      updatedByName={page.updatedByName ?? null}
      onSave={saveLegalPage}
    />
  );
}

export function LegalTabContent() {
  const [subtab, setSubtab] = useQueryState(
    "subtab",
    parseAsStringLiteral(LEGAL_SUBTABS).withDefault("terms").withOptions({ clearOnDefault: true }),
  );

  return (
    <TabsContent value="legal" className="flex flex-col gap-6">
      <Tabs
        value={subtab}
        onValueChange={(value) => setSubtab(value as LegalSubtab)}
        className="gap-6"
      >
        <TabsList
          variant="line"
          aria-label="Legal pages"
          className="border-border-divider w-full justify-start border-b"
        >
          {LEGAL_SUBTABS.map((slug) => (
            <TabsTrigger
              key={slug}
              value={slug}
              className="flex-none data-active:border-transparent data-active:bg-transparent"
            >
              {SUBTAB_LABELS[slug]}
            </TabsTrigger>
          ))}
        </TabsList>

        {LEGAL_SUBTABS.map((slug) => (
          <TabsContent key={slug} value={slug}>
            <LegalSubtabPanel slug={slug} />
          </TabsContent>
        ))}
      </Tabs>
    </TabsContent>
  );
}
