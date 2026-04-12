"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { legalKeys } from "./query-keys/legal";

/**
 * Subscribes to Realtime broadcast on legal_pages changes and invalidates
 * the React Query cache. Side-effect only (returns void).
 */
function useRealtimeLegalPages(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel("legal-pages-updates")
      .on("broadcast", { event: "legal_page_changed" }, () => {
        queryClient.invalidateQueries({ queryKey: legalKeys.all });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

export { useRealtimeLegalPages };
