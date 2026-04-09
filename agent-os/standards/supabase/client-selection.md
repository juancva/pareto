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

### Mobile client contract

The mobile client in `packages/db` exports via platform resolution:

```jsonc
// packages/db/package.json
{
  "exports": {
    ".": {
      "react-native": "./src/client.native.ts",  // SecureStore singleton
      "browser": "./src/client.web.ts",           // cookie-based, new per request
      "default": "./src/client.web.ts"
    },
    "./errors": "./src/errors.ts",
    "./types": "./src/client.ts"
  }
}
```

Metro picks `react-native` condition automatically. Next.js webpack picks `browser` or `default`.

The native client uses a **singleton with a null-guard**:

```ts
let client: ReturnType<typeof createSupabaseClient<Database>> | null = null;

export function createClient() {
  if (client) return client;
  // ... create and assign
  return client;
}
```

Singleton is safe on mobile because there is no Fluid Compute -- a single JS context runs for the app lifetime. On web, always create a new client per request.

The `@blueprint/db` package uses `peerDependenciesMeta` to avoid phantom peer warnings:

```jsonc
"peerDependenciesMeta": {
  "@supabase/ssr": { "optional": true },      // web only
  "expo-secure-store": { "optional": true }   // mobile only
}
```

Web apps install `@supabase/ssr`; mobile apps install `expo-secure-store`. Neither gets a warning for the missing peer.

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
