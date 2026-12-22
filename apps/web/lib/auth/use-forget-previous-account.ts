import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";

export function useForgetPreviousAccount(queryClient: QueryClient): void {
  const { refresh } = useRouter();

  useEffect(() => {
    let currentUserId: string | null = null;

    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((event, session) => {
      const previousUserId = currentUserId;
      currentUserId = session?.user.id ?? null;

      const accountLeft = previousUserId !== null && previousUserId !== currentUserId;
      if (event !== "SIGNED_OUT" && !accountLeft) return;

      queryClient.clear();
      refresh();
    });

    return () => subscription.unsubscribe();
  }, [queryClient, refresh]);
}
