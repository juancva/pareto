# ADR-0136: Single-runtime email dispatch core (Deno), not mirrored pairs

**Status:** Accepted (design approved 2026-06-11; implementation pending, goes through /shape-spec)
**Date:** 2026-06-11
**Cross-ref:** ADR-0080 (two-adapters drift rule), ADR-0123 (full email fidelity), ADR-0126 (send-email-hook), `agent-os/standards/global/backend-layer-selection.md`

## Context

Email leaves the platform through three doors with hand-rolled, divergent policies: `send-email-hook` (Deno, GoTrue auth emails: in-memory dedup Map, no gate, NOT in `email_logs`), `app/api/auth/post-signup-email` (Node, welcome: RPC pre-check + `email_welcome_enabled` gate + `email_logs`), `send-email` (Deno, fork templates: no dedup, `TEMPLATE_FLAG_MAP`, `email_logs`). Auth emails missing from `email_logs` grazes ADR-0123. The Node door's stated reason ("React Email JSX requires Node runtime") was falsified by ADR-0126: the hook renders React Email in Deno via `npm:@react-email`. `getBrand()` is duplicated Node/Deno with OPPOSITE error modes.

## Decision

1. **One email dispatch core in Deno** (`supabase/functions/_shared/dispatch-email.ts`), policy as data:
   - Idempotency backed by `email_logs` (append-only table = the dedup ledger; kills the cold-start-vulnerable in-memory Map).
   - Gate is declared policy per email class (security emails: `always_send`), not an absent code path.
   - `email_logs` row ALWAYS, auth emails included (closes the ADR-0123 gap).
2. **All three doors become adapters** of the core. The welcome flow re-platforms its render+send into the Edge Function layer; the Node route remains only as a thin auth adapter (or is deleted: /shape-spec decides against the live call-site inventory).
3. **No cross-runtime email mirroring and no shared-package machinery.** The deep move is removing the second runtime from the email domain, not managing the mirror better. With one runtime, the Node `getBrand` copy and template duplication dissolve.
4. **`getBrand` never throws.** Missing brand values degrade to documented fallbacks + an alertable error (ADR-0135). A password recovery must never be blocked by a cosmetic branding gap (the prior Deno throw inverted that priority).

## Considered options

- **Mirrored dispatch pair Node/Deno + parity tests (rejected):** two coordinated shallow modules instead of one deep one; policy locality halved forever. ADR-0080 manages mirrors when unavoidable; here the second runtime is avoidable.
- **Keep three independent doors (rejected):** the divergence is accidental, not designed; auth emails stay invisible to the audit trail.

## Consequences

- Riskiest slice: touching `send-email-hook` (highest-risk function by its own contract). Prototype the welcome-via-EF slice first; `test:functions` harness is the safety net.
- `apps/web/lib/email/` shrinks to (at most) a thin client; backend-layer-selection's "JSX rendering -> Route Handler" example must be corrected (Deno renders JSX emails).
