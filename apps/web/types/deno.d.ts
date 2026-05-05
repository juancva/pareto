/**
 * Minimal Deno type stubs for type-checking Edge Function source files in the
 * Node/TypeScript context. These stubs satisfy the TypeScript compiler when it
 * follows import chains from tests into supabase/functions/_shared/*.ts.
 *
 * The actual Deno runtime provides real implementations; these are type-only.
 */
declare namespace Deno {
  interface Env {
    get(key: string): string | undefined;
  }
  const env: Env;
}
