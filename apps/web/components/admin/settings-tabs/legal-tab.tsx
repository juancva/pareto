"use client";

import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { useLegalPages, LegalPageConflictError, legalKeys } from "@repo/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { ERROR_TEXT } from "@repo/db/errors";
import { unwrapAction } from "@/lib/actions/types";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";

const LEGAL_SUBTABS = ["terms", "privacy"] as const;

function LegalPageMissingState({ slug }: { slug: "terms" | "privacy" }) {
  const labels = {
    terms: "Terms of Service",
    privacy: "Privacy Policy",
  } as const;
  return (
    <Card className="py-0">
      <CardContent className="py-8 text-center">
        <p className="text-muted-foreground text-sm">
          No {labels[slug]} content found. Check that the database seed ran correctly, or contact an
          administrator.
        </p>
      </CardContent>
    </Card>
  );
}

export function LegalTabContent() {
  const { data: legalPages } = useLegalPages();
  const queryClient = useQueryClient();
  const handleSave = async (data: {
    slug: "terms" | "privacy";
    title: string;
    contentHtml: string;
    isPublished: boolean;
    expectedUpdatedAt: string | null;
  }) => {
    const result = await upsertLegalPageAction(data);
    if (result.error?.code === "conflict") {
      throw new LegalPageConflictError(null, ERROR_TEXT.conflict);
    }
    const { updatedAt } = unwrapAction(result);
    queryClient.invalidateQueries({ queryKey: legalKeys.all });
    return { updatedAt };
  };
  const [subtab, setSubtab] = useQueryState(
    "subtab",
    parseAsStringLiteral(LEGAL_SUBTABS).withDefault("terms").withOptions({ clearOnDefault: true }),
  );

  const termsPage = legalPages?.find((p) => p.slug === "terms");
  const privacyPage = legalPages?.find((p) => p.slug === "privacy");

  return (
    <TabsContent value="legal" className="flex flex-col gap-6">
      <Tabs
        value={subtab}
        onValueChange={(v) => setSubtab(v as (typeof LEGAL_SUBTABS)[number])}
        className="gap-6"
      >
        <TabsList
          variant="line"
          aria-label="Legal pages"
          className="border-border-divider w-full justify-start border-b"
        >
          <TabsTrigger
            value="terms"
            className="flex-none data-active:border-transparent data-active:bg-transparent"
          >
            Terms of Service
          </TabsTrigger>
          <TabsTrigger
            value="privacy"
            className="flex-none data-active:border-transparent data-active:bg-transparent"
          >
            Privacy Policy
          </TabsTrigger>
        </TabsList>

        <TabsContent value="terms">
          {termsPage ? (
            <LegalPageEditor
              slug="terms"
              initialContent={termsPage.contentHtml}
              updatedAt={termsPage.updatedAt}
              updatedByName={termsPage.updatedByName ?? null}
              onSave={handleSave}
            />
          ) : (
            <LegalPageMissingState slug="terms" />
          )}
        </TabsContent>
        <TabsContent value="privacy">
          {privacyPage ? (
            <LegalPageEditor
              slug="privacy"
              initialContent={privacyPage.contentHtml}
              updatedAt={privacyPage.updatedAt}
              updatedByName={privacyPage.updatedByName ?? null}
              onSave={handleSave}
            />
          ) : (
            <LegalPageMissingState slug="privacy" />
          )}
        </TabsContent>
      </Tabs>
    </TabsContent>
  );
}
