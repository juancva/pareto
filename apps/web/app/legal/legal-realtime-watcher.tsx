"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@blueprint/db";

/**
 * Subscribes to legal_page_changed broadcast events and refreshes the
 * Server Component tree so public visitors see updated content immediately.
 * Side-effect only (renders nothing).
 */
export function LegalRealtimeWatcher() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel("legal-pages-updates")
      .on("broadcast", { event: "legal_page_changed" }, () => {
        router.refresh();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
