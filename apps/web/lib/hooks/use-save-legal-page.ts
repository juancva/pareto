"use client";

import { useQueryClient } from "@tanstack/react-query";
import { legalKeys } from "@repo/hooks";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";
import { unwrapAction } from "@/lib/actions/types";
import type { LegalSlug } from "@/lib/legal/legal-pages";

export interface LegalPageInput {
  slug: LegalSlug;
  title: string;
  contentHtml: string;
  isPublished: boolean;
  expectedUpdatedAt: string | null;
}

export function useSaveLegalPage() {
  const queryClient = useQueryClient();

  return async (input: LegalPageInput) => {
    const result = await upsertLegalPageAction(input);
    if (result.error?.code === "conflict") {
      await queryClient.invalidateQueries({ queryKey: legalKeys.all }, { throwOnError: true });
    }
    const { updatedAt } = unwrapAction(result);
    void queryClient.invalidateQueries({ queryKey: legalKeys.all });
    return { updatedAt };
  };
}
