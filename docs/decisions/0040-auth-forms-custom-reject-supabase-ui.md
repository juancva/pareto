---
ID: ADR-0040
TITLE: Auth Forms Stay Custom, Reject Supabase UI Auth Components
AI_CONTEXT: Load when modifying auth forms, considering Supabase UI auth blocks, or upgrading the login/signup UI
DEPENDENCIES:
  - decisions/0026-ui-first-before-business-logic.md
---

# 0040. Auth Forms Stay Custom, Reject Supabase UI Auth Components

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

Phase 4A evaluated whether to adopt platform auth components (Supabase UI `password-based-auth`, `social-auth`) or shadcn/ui login blocks for Blueprint's auth pages. Blueprint has 4 Supabase client variants (`lib/supabase/client.ts`, `server.ts`, `proxy.ts`, `service.ts`) with specific cookie handling via `proxy.ts`. The auth forms already work correctly with this architecture.

## Considered Options

- **Keep custom auth forms, use shadcn login-02/signup-02 as layout reference only** (layout-first, logic-untouched strategy)
- **Adopt Supabase UI auth components** (`password-based-auth`, `social-auth`): full auth forms with built-in Supabase client
- **Adopt shadcn login blocks as-is**: markup-only templates, replace existing forms entirely

## Decision Outcome

**Chosen:** Keep custom auth forms with login-02/signup-02 as layout reference.

Supabase UI auth components bundle their own `createBrowserClient` from `@supabase/ssr`, which conflicts with Blueprint's 4-client architecture. Using them would create duplicate Supabase client instantiation, bypass `proxy.ts` session management, and introduce two cookie-handling strategies. shadcn login blocks are markup-only (no logic), so adopting them would mean deleting their content and pasting existing logic back in (net zero value).

### Implementation Strategy (layout-first, logic-untouched)

1. Install login-02/signup-02 as SEPARATE reference files
2. Extract ONLY layout/JSX structure (split layout, image panel, card positioning)
3. Wrap EXISTING auth logic inside new layout (copy line-by-line, do not rewrite)
4. Delete reference files
5. Test EVERY auth flow end-to-end before committing; any regression = revert

### Consequences

- Auth logic remains correctly wired to `lib/supabase/client.ts` (no client conflict)
- Visual upgrade from centered card to split layout (login-02/signup-02 pattern)
- Cannot use Supabase UI auth components without forking them (accepted tradeoff)
- Future OAuth/2FA: build custom using existing primitives (5 lines per provider)
- `protect-prebuilt-code` rule applies: auth flow logic = Level 3 (requires explicit approval to modify)
- Applies to all 6 auth pages: `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`
