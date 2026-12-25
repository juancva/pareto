"use client";

import { parseAsStringLiteral, useQueryState } from "nuqs";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { LegalPageLoader } from "@/components/admin/settings-tabs/legal-page-loader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSaveLegalPage } from "@/lib/hooks/use-save-legal-page";

const LEGAL_SUBTABS = ["terms", "privacy"] as const;
type LegalSubtab = (typeof LEGAL_SUBTABS)[number];

const SUBTAB_LABELS: Record<LegalSubtab, string> = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
};

function LegalSubtabPanel({ slug }: { slug: LegalSubtab }) {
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
    parseAsStringLiteral(LEGAL_SUBTABS).withDefault("terms").withOptions({ clearOnDefault: true }),
  );

  return (
    <TabsContent value="legal" className="flex flex-col gap-6">
      <Tabs
        value={subtab}
        onValueChange={(value) => setSubtab(LEGAL_SUBTABS.find((known) => known === value) ?? null)}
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
