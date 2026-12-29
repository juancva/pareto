"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { legalKeys } from "@repo/hooks";
import { upsertLegalPageAction } from "@/lib/actions/admin/upsert-legal-page";
import { unwrapAction } from "@/lib/actions/types";
import { reportFailure } from "@/lib/errors/report-failure";
import type { LegalSlug } from "@/lib/legal/legal-pages";

interface LegalPageInput {
  slug: LegalSlug;
  title: string;
  contentHtml: string;
  expectedUpdatedAt: string | null;
}

export function useSaveLegalPage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: LegalPageInput) => {
      const result = await upsertLegalPageAction(input);
      if (result.error?.code === "conflict") {
        await queryClient.invalidateQueries({ queryKey: legalKeys.all }, { throwOnError: true });
      }
      return unwrapAction(result);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: legalKeys.all }),
    onError: (error, { slug }) => reportFailure("legal-page.save", error, { slug }),
  });
}
