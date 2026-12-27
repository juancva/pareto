"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { legalKeys } from "./query-keys/legal";
import { useRealtimeChannel } from "./use-realtime-channel";
import { legalPagesQueryOptions } from "./queries/legal";

function useLegalPages() {
  useRealtimeChannel({
    channel: "legal-pages-updates",
    event: "legal_page_changed",
    invalidateKey: legalKeys.all,
  });

  return useQuery(legalPagesQueryOptions(createClient()));
}

export { useLegalPages };
