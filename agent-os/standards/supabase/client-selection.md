# Supabase Client Selection

Three clients exist — never mix them. Using the wrong one will cause auth bugs or runtime errors.

## Which client to use

| Where your code runs | Import from |
|---|---|
| Component with `"use client"` at the top | `@/lib/supabase/client` |
| Server Component (no `"use client"`) | `@/lib/supabase/server` |
| Inside `proxy.ts` only | `@/lib/supabase/proxy` — do not use elsewhere |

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
