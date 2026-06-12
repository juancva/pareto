/**
 * Auth context for Pareto mobile.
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

import { createClient } from "@repo/db";

import { clearPersistedCache } from "./query-client";

type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // S1-S11: lazy construction; SecureStore adapter is ready when component mounts
  const supabase = useRef(createClient()).current;
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Guards the getSession/onAuthStateChange race (Finding #5):
  // onAuthStateChange("INITIAL_SESSION") can fire before the getSession()
  // Promise resolves. Without this flag the Promise overwrites the listener's
  // fresher session with a potentially stale read.
  // Standard: .claude/skills/project-standards/reference/mobile.md (3-part pattern)
  const initialSessionFiredRef = useRef(false);

  useEffect(() => {
    // Get initial session — fallback in case the SDK fires no INITIAL_SESSION
    // (extremely rare: SDK contract guarantees INITIAL_SESSION fires, but the
    // fallback keeps isLoading=false on degraded SecureStore reads).
    supabase.auth
      .getSession()
      .then(({ data: { session: s } }) => {
        // Skip if onAuthStateChange already fired INITIAL_SESSION: the
        // listener's session is at least as fresh and must not be overwritten.
        if (initialSessionFiredRef.current) return;
        setSession(s);
      })
      .catch(() => {
        // SecureStore corrupted, network unreachable, etc.
        if (!initialSessionFiredRef.current) setSession(null);
      })
      .finally(() => {
        setIsLoading(false);
      });

    // Listen for auth changes — callback must be synchronous (auth-listener-sync-only).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "INITIAL_SESSION") {
        // Mark that the listener has provided the authoritative initial session.
        // Subsequent resolution of the getSession() Promise (above) will be
        // ignored, preventing the stale-overwrite race.
        initialSessionFiredRef.current = true;
        setIsLoading(false);
      }
      if (event === "TOKEN_REFRESHED" && s) {
        // Refresh auth on all realtime channels so private=true subscriptions
        // don't lose their JWT after ~1h. supabase.realtime.setAuth is sync.
        // Standard: supabase/realtime-cleanup (slice 8 standard amend).
        supabase.realtime.setAuth(s.access_token);
      }
      // S7-EC08: clear RQ cache + persisted AsyncStorage on sign-out to
      // prevent User A's profile/admin data flashing while User B's network
      // response is in flight on a shared device. The "auth" prefix
      // exclusion in persistQueryClient only protects auth queries.
      if (event === "SIGNED_OUT") {
        clearPersistedCache();
      }
      // SIGNED_OUT: setSession(null) below triggers AuthGate navigation.
      // USER_UPDATED: setSession(s) below propagates fresh user data.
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
      } else if (state === "background") {
        // S1-S16: only stop refresh on "background"; "inactive" is iOS-only transient
        // state (notification pull-down, app switcher) and should not interrupt refresh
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
