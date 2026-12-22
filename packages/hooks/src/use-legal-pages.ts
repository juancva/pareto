"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { legalKeys } from "./query-keys/legal";
import { useRealtimeChannel } from "./use-realtime-channel";
import { legalPagesQueryOptions } from "./queries/legal";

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
