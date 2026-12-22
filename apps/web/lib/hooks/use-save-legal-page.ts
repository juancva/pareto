"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LegalPageConflictError, legalKeys } from "@repo/hooks";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";

export interface LegalPageInput {
  slug: "terms" | "privacy";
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
      throw new LegalPageConflictError(result.error.message);
    }
    if (result.error) throw new Error(result.error.message);
    void queryClient.invalidateQueries({ queryKey: legalKeys.all });
    return { updatedAt: result.data.updatedAt };
  };
}
