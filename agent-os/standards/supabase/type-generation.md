# Supabase Type Generation

Always generate TypeScript types from your Supabase schema. Never write database types manually.

## Setup

```bash
# Install Supabase CLI
pnpm add -D supabase

# Login and link to your project
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF

# Generate types
npx supabase gen types typescript --project-id "$PROJECT_REF" > src/types/database.types.ts
```

Add to `package.json`:

```json
{
  "scripts": {
    "types:gen": "supabase gen types typescript --project-id $SUPABASE_PROJECT_REF > src/types/database.types.ts"
  }
}
```

Run `pnpm types:gen` every time you change the database schema.

## Use the generated types in Supabase clients

```ts
// lib/supabase/client.ts
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database.types'

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )
}
```

Same pattern for `server.ts` and `proxy.ts`.

## Derive types from generated types

```ts
import type { Database } from '@/types/database.types'

// Row = what you get back from SELECT
type Project = Database['public']['Tables']['projects']['Row']

// Insert = what you send for INSERT (no auto-generated fields like id, created_at)
type NewProject = Database['public']['Tables']['projects']['Insert']

// Update = what you send for UPDATE (all fields optional)
type ProjectUpdate = Database['public']['Tables']['projects']['Update']
```

## Regenerate after every schema change

Create a habit: schema migration → run `pnpm types:gen` → commit both files together.

```bash
# After creating a migration:
npx supabase db push     # apply migration
pnpm types:gen           # regenerate types
git add supabase/migrations/ src/types/database.types.ts
```

## Rules

- Never manually define types for database tables — always generate them
- Commit `database.types.ts` to git — it's a generated file but it documents your schema
- After any schema change, regenerate before writing new queries
- Use `Database['public']['Tables']['tablename']['Row']` not custom interfaces for DB rows
