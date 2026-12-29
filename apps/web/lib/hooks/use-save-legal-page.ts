"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { legalKeys, readLatestOnConflict } from "@repo/hooks";
import { upsertLegalPageAction } from "@/lib/legal/server-actions";
import { unwrapAction } from "@/lib/actions/types";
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
      readLatestOnConflict(queryClient, legalKeys.all, async () =>
        unwrapAction(await upsertLegalPageAction(input)),
      ),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: legalKeys.all }),
    onError: (error, { slug }) => reportFailure("legal-page.save", error, { slug }),
  });
}
