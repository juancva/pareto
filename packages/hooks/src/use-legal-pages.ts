"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@pareto/db";

import { legalKeys } from "./query-keys/legal";
import { useRealtimeChannel } from "./use-realtime-channel";
import { legalPagesQueryOptions } from "./queries/legal";

/**
 * Error thrown when the upsert_legal_page RPC raises ERRCODE 40001 with the
 * "concurrent_modification" signal. The browser hook that originally threw
 * this was removed (the RPC is REVOKEd from authenticated and now reachable
 * only via apps/web/lib/actions/admin/upsert-legal-page.ts), but the error
 * contract is still consumed in two places:
 *  - apps/web/components/admin/admin-settings-tabs.tsx wraps the server-action
 *    `conflict` envelope by throwing this class, so the editor can branch on
 *    it via `instanceof`.
 *  - apps/web/components/admin/legal-page-editor.tsx catches it to open the
 *    conflict AlertDialog.
 *
 * `currentUpdatedAt` lets the UI adopt the live baseline without an extra
 * refetch. Falls back to null when the server-action error envelope omits it.
 */
class LegalPageConflictError extends Error {
  readonly code = "conflict" as const;
  readonly currentUpdatedAt: string | null;
  constructor(
    currentUpdatedAt: string | null = null,
    message = "Another admin edited this page while you were editing.",
  ) {
    super(message);
    this.name = "LegalPageConflictError";
    this.currentUpdatedAt = currentUpdatedAt;
  }
}

function useLegalPages() {
  useRealtimeChannel({
    channel: "legal-pages-updates",
    event: "legal_page_changed",
    invalidateKey: legalKeys.all,
  });

  return useQuery(legalPagesQueryOptions(createClient()));
}

export { useLegalPages, LegalPageConflictError };
