"use client";

import { useQueryState, parseAsStringLiteral } from "nuqs";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { useLegalPages, LegalPageConflictError, legalKeys } from "@pareto/hooks";
import type { LegalPage } from "@pareto/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";

const LEGAL_SUBTABS = ["terms", "privacy"] as const;

interface LegalTabContentProps {
  initialLegalPages: LegalPage[];
}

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

export function LegalTabContent({ initialLegalPages }: LegalTabContentProps) {
  const { data: legalPages } = useLegalPages(initialLegalPages);
  const queryClient = useQueryClient();
  /**
   * Save handler routed through a server action so HTML is sanitized
   * server-side before reaching the RPC. The shared useUpsertLegalPage hook
   * (packages/hooks) talks to the RPC directly and is intentionally bypassed
   * here so an admin cookie cannot store XSS payloads via the editor or via
   * a hand-crafted client call (Wave 3B).
   */
  const handleSave = async (data: {
    slug: "terms" | "privacy";
    title: string;
    contentHtml: string;
    isPublished: boolean;
    expectedUpdatedAt: string | null;
  }) => {
    const result = await upsertLegalPageAction(data);
    if (result.error) {
      if (result.error.code === "conflict") {
        // RPC's optimistic-concurrency raise. We cannot recover the live
        // timestamp from the action surface (DETAIL is consumed inside
        // withAction). The Realtime push will land within ~1s and the
        // editor's Realtime-driven baseline sync handles the rest.
        throw new LegalPageConflictError(null, result.error.message);
      }
      throw new Error(result.error.message);
    }
    queryClient.invalidateQueries({ queryKey: legalKeys.all });
    return { updatedAt: result.data.updatedAt };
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
