import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { QueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { reportError } from "@/lib/observability";
import { isLeavingAsAnotherUser, useIsLeavingAsAnotherUser } from "./leave-as-another-user";

const ROUTES_THAT_LEAVE_AFTER_SIGN_IN = ["/login", "/sign-up", "/confirm"];

export function useForgetPreviousUser(queryClient: QueryClient): void {
  const { refresh } = useRouter();
  const pathname = usePathname();
  const isLeaving = useIsLeavingAsAnotherUser();
  const knownUserId = useRef<string | null>(null);
  const missedWhileLeaving = useRef<() => void>(undefined);

  useEffect(() => {
    if (isLeaving) return;
    missedWhileLeaving.current?.();
    missedWhileLeaving.current = undefined;
  }, [isLeaving]);

  useEffect(() => {
    function follow(event: AuthChangeEvent, session: Session | null) {
      if (isLeavingAsAnotherUser()) {
        missedWhileLeaving.current = () => follow(event, session);
        return;
      }
      const previousUserId = knownUserId.current;
      const userId = session?.user.id ?? null;
      knownUserId.current = userId;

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
    }

    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange(follow);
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
