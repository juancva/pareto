# CORS Shared Module

One centralized CORS module for all Edge Functions.
Never wildcard `*`. Origin whitelisting only.

## Pattern

```ts
// supabase/functions/_shared/cors.ts
const ALLOWED_ORIGINS = Deno.env.get('ALLOWED_ORIGINS')?.split(',') || [];

if (!ALLOWED_ORIGINS.length && Deno.env.get('ENV') === 'production') {
  throw new Error('ALLOWED_ORIGINS must be set in production');
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const isAllowed = origin && ALLOWED_ORIGINS.some(allowed =>
    origin === allowed || origin.endsWith(`.${allowed}`)
  );

  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : '',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  };
}
```

## Rules

- Single shared module imported by all Edge Functions
- Never use `'*'` for Access-Control-Allow-Origin
- Use origin echo pattern (return the requesting origin if allowed)
- Fail at startup if `ALLOWED_ORIGINS` missing in production
- Include localhost origins only in development
- Case-sensitive matching, no regex wildcards
