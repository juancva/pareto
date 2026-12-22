import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { reportError } from "@/lib/observability";

const LOGIN_FORM_ROUTE = "/login";

export function useForgetPreviousAccount(queryClient: QueryClient): void {
  const { refresh } = useRouter();
  const pathname = usePathname();
  const knownUserId = useRef<string | null>(null);

  useEffect(() => {
    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((event, session) => {
      const previousUserId = knownUserId.current;
      const userId = session?.user.id ?? null;
      knownUserId.current = userId;

      const accountLeft = previousUserId !== null && previousUserId !== userId;
      if (event !== "SIGNED_OUT" && !accountLeft) return;

      const accountReplaced = accountLeft && userId !== null;
      if (accountReplaced && window.location.pathname !== LOGIN_FORM_ROUTE) {
        window.location.reload();
        return;
      }
      queryClient.clear();
      refresh();
    });

    return () => subscription.unsubscribe();
  }, [queryClient, refresh]);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data: { session } }) => {
        if (!session) return;
        const previousUserId = knownUserId.current;
        knownUserId.current = session.user.id;
        if (previousUserId !== null && previousUserId !== session.user.id) window.location.reload();
      })
      .catch((err: unknown) => reportError(err, { source: "forget-previous-account" }));
  }, [pathname]);
}
