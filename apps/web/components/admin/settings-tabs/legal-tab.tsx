"use client";

import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { LegalPageLoader } from "@/components/admin/settings-tabs/legal-page-loader";
import { LegalPageConflictError, legalKeys } from "@repo/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { ERROR_TEXT } from "@repo/db/errors";
import { unwrapAction } from "@/lib/actions/types";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";

const LEGAL_SUBTABS = ["terms", "privacy"] as const;

export function LegalTabContent() {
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
          <LegalPageLoader slug="terms">
            {(page) => (
              <LegalPageEditor
                slug="terms"
                initialContent={page.contentHtml}
                updatedAt={page.updatedAt}
                updatedByName={page.updatedByName ?? null}
                onSave={handleSave}
              />
            )}
          </LegalPageLoader>
        </TabsContent>
        <TabsContent value="privacy">
          <LegalPageLoader slug="privacy">
            {(page) => (
              <LegalPageEditor
                slug="privacy"
                initialContent={page.contentHtml}
                updatedAt={page.updatedAt}
                updatedByName={page.updatedByName ?? null}
                onSave={handleSave}
              />
            )}
          </LegalPageLoader>
        </TabsContent>
      </Tabs>
    </TabsContent>
  );
}
