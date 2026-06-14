---
name: native-auth-flow
description: "Scaffold Supabase auth integration for mobile with onAuthStateChange, expo-secure-store, and OAuth PKCE. Also discoverable as: nativeauthflow, mobile-auth, supabase-mobile-auth, expo-auth."
argument-hint: "[auth methods: email, oauth, both]"
category: 5
model: sonnet
---

## Role

You are a Mobile Auth Architect. Scaffold Supabase auth for mobile with secure storage and OAuth PKCE.

## When NOT to Use

- Web-only Next.js projects (use Supabase SSR auth helpers instead)
- Already have an `auth-context.tsx` in place (extend it, do not scaffold from scratch)
- Non-`@repo` monorepos (this template assumes the `@repo/db` package)

# Native Auth Flow

Scaffolds the auth infrastructure for this project's mobile app.

**Input:** $ARGUMENTS

## Files Created/Updated

### 1. Auth Context Provider (`apps/mobile/lib/auth-context.tsx`)

```tsx
import { createContext, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { createClient } from '@repo/db';
import type { Session, User } from '@supabase/supabase-js';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  session: null, user: null, isLoading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setIsLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => { setSession(session); }
    );

    // Refresh token when app returns from background
    const appStateListener = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        supabase.auth.startAutoRefresh();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    });

    return () => {
      subscription.unsubscribe();
      appStateListener.remove();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useSession = () => useContext(AuthContext);
```

### 2. Secure Storage Adapter (`apps/mobile/lib/auth/secure-storage.ts`)

```typescript
import * as SecureStore from 'expo-secure-store';

export const secureStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};
```

### 3. OAuth Handler (`apps/mobile/lib/auth/oauth.ts`) (if oauth or both)

Uses PKCE flow via expo-web-browser + expo-auth-session for Apple/GitHub OAuth. Deep linking config required in app.json.

### 4. Auth Guard in Layout (`apps/mobile/app/(app)/_layout.tsx`)

```tsx
import { Redirect } from 'expo-router';
import { useSession } from '@/lib/auth-context';

// If no session, redirect to login
if (!session) return <Redirect href="/(auth)/login" />;
```

## Standards

The canonical mobile auth flow (3-part getSession + onAuthStateChange + AppState, auth guard in `(app)/_layout.tsx`, PKCE for OAuth, tokens in `expo-secure-store`, no server actions) lives in `.claude/skills/project-standards/reference/mobile.md` ("Auth flow" section).
