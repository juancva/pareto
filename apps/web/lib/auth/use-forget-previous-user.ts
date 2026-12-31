import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { reportError } from "@/lib/observability";
import { isLeavingAsAnotherUser } from "./leave-as-another-user";

const ROUTES_THAT_LEAVE_AFTER_SIGN_IN = ["/login", "/sign-up", "/confirm"];

export function useForgetPreviousUser(queryClient: QueryClient): void {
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
      if (isLeavingAsAnotherUser()) return;

      const userLeft = previousUserId !== null && previousUserId !== userId;
      if (event !== "SIGNED_OUT" && !userLeft) return;

      const userReplaced = userLeft && userId !== null;
      const formWillLeave = ROUTES_THAT_LEAVE_AFTER_SIGN_IN.includes(window.location.pathname);
      if (userReplaced && !formWillLeave) {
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
      .then(({ data: { session }, error }) => {
        if (error) throw error;
        if (!session) return;
        const previousUserId = knownUserId.current;
        knownUserId.current = session.user.id;
        if (previousUserId !== null && previousUserId !== session.user.id) window.location.reload();
      })
      .catch((err: unknown) => reportError(err, { source: "forget-previous-user" }));
  }, [pathname]);
}
