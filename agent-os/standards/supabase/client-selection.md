# Supabase Client Selection

Three clients exist — never mix them. Using the wrong one will cause auth bugs or runtime errors.

## Which client to use

| Where your code runs                     | Import from                                   |
| ---------------------------------------- | --------------------------------------------- |
| Component with `"use client"` at the top | `@/lib/supabase/client`                       |
| Server Component (no `"use client"`)     | `@/lib/supabase/server`                       |
| Inside `proxy.ts` only                   | `@/lib/supabase/proxy` — do not use elsewhere |

## Rules

- Always call `createClient()` **inside the function body** — never at module/file level
- Never import `@/lib/supabase/server` in a client component — Next.js will throw an error
- The server client is `async` — you must `await createClient()`

## Examples

```tsx
// ✅ Server Component
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const supabase = await createClient(); // await required, inside function
  const { data } = await supabase.auth.getClaims();
}

// ✅ Client Component
import { createClient } from "@/lib/supabase/client";

export function MyForm() {
  const supabase = createClient(); // no await, inside function
}

// ❌ Never — global client breaks Fluid compute
const supabase = createClient();
export default async function Page() { ... }
```

## How to tell which component you're in

If the file starts with `"use client"` → use `@/lib/supabase/client`
If the file has no directive (or `"use server"`) → use `@/lib/supabase/server`

## Mobile Client

On React Native (Expo), the Supabase client uses `@supabase/supabase-js` with `expo-secure-store` for secure token storage.

```ts
// packages/db/client.native.ts
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { env } from "@/env";

const supabase = createClient(
  env.EXPO_PUBLIC_SUPABASE_URL,
  env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      storage: {
        getItem: SecureStore.getItemAsync,
        setItem: SecureStore.setItemAsync,
        removeItem: SecureStore.deleteItemAsync,
      },
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false, // no URL-based auth on mobile
    },
  },
);

export { supabase };
```

Key differences from web:

| Rule                 | Web                                 | Mobile                                        |
| -------------------- | ----------------------------------- | --------------------------------------------- |
| Singleton OK?        | No (Fluid compute, new per request) | Yes (single JS context, singleton is correct) |
| Token storage        | Cookies (via server client)         | expo-secure-store                             |
| `detectSessionInUrl` | true (default)                      | false (no browser URL bar)                    |
| Token refresh        | Automatic via proxy.ts              | Automatic via AppState listener               |

### AppState token refresh

```ts
import { AppState } from "react-native";

AppState.addEventListener("change", (state) => {
  if (state === "active") {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
```

This ensures tokens refresh when the app returns to the foreground, and stops unnecessary network calls when backgrounded.
