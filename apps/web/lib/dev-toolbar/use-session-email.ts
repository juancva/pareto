import { useEffect, useState } from "react";
import { createClient } from "@repo/db";

export function useSessionEmail(): string | null | undefined {
  const [email, setEmail] = useState<string | null>();

  useEffect(() => {
    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((_event, session) =>
      setEmail(session ? (session.user.email ?? "") : null),
    );
    return () => subscription.unsubscribe();
  }, []);

  return email;
}
