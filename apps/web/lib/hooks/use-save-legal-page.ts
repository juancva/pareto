"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { legalKeys, saveVersioned } from "@repo/hooks";
import { upsertLegalPageAction } from "@/lib/legal/server-actions";
import { callAction } from "@/lib/actions/call-action";
import { reportFailure } from "@/lib/errors/report-failure";
import type { LegalSlug } from "@/lib/legal/legal-pages";

interface LegalPageInput {
  slug: LegalSlug;
  contentHtml: string;
  expectedUpdatedAt: string | null;
}

export function useSaveLegalPage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: LegalPageInput) =>
      saveVersioned(queryClient, {
        queryKey: legalKeys.all,
        idField: "slug",
        expectedUpdatedAt: input.expectedUpdatedAt,
        save: () => callAction(() => upsertLegalPageAction(input)),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: legalKeys.all }),
    onError: (error, { slug }) => reportFailure("legal-page.save", error, { slug }),
  });
}
