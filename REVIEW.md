# Code Review Guidelines

## Always check
- New API endpoints (Route Handlers, Edge Functions) have integration tests
- New RPC functions have tests covering happy path + auth failure
- Database migrations are backward-compatible (no DROP without 3-step pattern)
- Error messages don't leak internal details to users
- Observability calls use lib/observability/ API, never direct imports

## Style
- Prefer discriminated unions + switch/case over chained if/instanceof
- Use structured logging via reportError()/trackEvent(), not console.log
- Guard clauses over nested if-else (early return pattern)

## Skip
- Generated types: supabase/functions/_shared/database.types.ts
- Formatting-only changes in pnpm-lock.yaml
- Files in node_modules/, .next/, dist/
