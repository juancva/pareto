# Type-Safe RPC: Generated Types from Database

Without generated types, TypeScript strict mode is useless — Supabase RPC returns `any`.

> **Analogía:** Imagina que contratas un mensajero pero nunca le dices qué lleva en el paquete. TypeScript es el mensajero — si no le dices la forma exacta de los datos (types), no puede avisarte si algo está mal.

## The Problem

```ts
// Without codegen: RPC returns 'any' — TypeScript can't help
const { data } = await supabase.rpc('get_products');
data.nonExistentField; // No error! Silent bug in production
```

## The Solution: Supabase CLI Codegen

```bash
# Generate types from your database schema
npx supabase gen types typescript --project-id $PROJECT_ID > src/types/database.ts

# Or from local DB
npx supabase gen types typescript --local > src/types/database.ts
```

```ts
// src/lib/supabase.ts
import { Database } from '@/types/database';
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient<Database>(url, key);

// Now RPC calls are fully typed!
const { data } = await supabase.rpc('get_products');
data.nonExistentField; // TS Error! Caught at compile time
```

## DTO Transformation (Don't Leak DB Schema)

```ts
// BAD: exposing raw DB columns to UI
// UI component sees: { created_at, updated_at, deleted_at, seller_id, ... }

// GOOD: transform at hook boundary
function useProducts() {
  return useQuery({
    queryKey: productKeys.list(),
    queryFn: async () => {
      const { data } = await supabase.rpc('get_products');
      return data;
    },
    select: (data) => data.map(toProductDTO), // transform here
  });
}

// Clean DTO for UI consumption
function toProductDTO(row: DbProduct): Product {
  return {
    id: row.id,
    title: row.title,
    price: row.price,
    sellerName: row.seller_display_name, // renamed for clarity
    isNew: dayjs().diff(row.created_at, 'day') < 7,
  };
}
```

## Rules

- Run `supabase gen types` after every migration — automate in CI or pre-commit hook
- Always type the Supabase client with `createClient<Database>()`
- Transform DB rows → DTOs at the hook/service boundary, never in UI components
- Use `select` in React Query for consumer-specific transformations
- Keep `database.ts` auto-generated — never edit manually
- RPC function return types are inferred from the generated types automatically
- See also: `response-shaping` for named DTO tiers (Ref, Summary, Detail)
