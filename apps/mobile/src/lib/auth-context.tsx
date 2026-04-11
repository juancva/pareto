/**
 * Auth context for Blueprint mobile.
 *
 * Drives navigation: authenticated users see (app), others see (auth).
 * Uses supabase.auth.onAuthStateChange (not polling).
 * Handles AppState changes to refresh tokens when app returns from background.
 */
import type { Session } from "@supabase/supabase-js";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert, AppState } from "react-native";

import { createClient } from "@blueprint/db";

const supabase = createClient();

type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    supabase.auth
      .getSession()
      .then(({ data: { session: s } }) => {
        setSession(s);
      })
      .catch(() => {
        // SecureStore corrupted, network unreachable, etc.
        setSession(null);
      })
      .finally(() => {
        setIsLoading(false);
      });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Refresh token when app comes back from background (only if signed in).
  // Use a ref to avoid stale closure: the AppState listener captures `session`
  // at subscription time, so without a ref, sign-in sets session but the
  // existing listener still sees null and skips startAutoRefresh.
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (!sessionRef.current) return;
      if (state === "active") {
        supabase.auth.startAutoRefresh();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    });

    return () => subscription.remove();
  }, []);

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      Alert.alert("Sign out failed", "Check your connection and try again.");
    }
  }, []);

  return (
    <AuthContext.Provider value={{ session, isLoading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
