# ADR-0094: Remove stripe_webhook_events scaffold and ai_usage_logs phantom code

- **Status:** Accepted
- **Date:** 2026-05-18
- **Related:** ADR-0020 (DB-First Logging Philosophy), ADR-0022 (PostHog Optional), ADR-0062 (Backend Layer Selection)

## Context

Two logging-adjacent features in the template provided no value or were outright broken:

1. **`stripe_webhook_events` table + `check_and_record_webhook_event()` RPC + `supabase/functions/_examples/stripe-webhook/`**: idempotency ledger + ejemplo de Edge Function para webhooks de Stripe. El template está documentado como "auth-only" en `CLAUDE.md` y Stripe figura en `docs/product/roadmap-ideas.md` como feature futura. El scaffold no estaba enganchado a ninguna ruta real; cualquier fork que adoptara Stripe iba a reescribir tanto el handler como el ledger según su modelo de negocio.

2. **`logAIUsage()` + `AIUsagePayload` type**: función wrapper para `log_ai_usage_event` RPC con un caller en `/api/ai/chat/route.ts` que registraba tokens y costo. **La RPC nunca se migró a la base de datos.** Cada prompt al AI chat llamaba un endpoint inexistente y fallaba en silencio porque `callRpc()` engulle errores. Era un bug latente y código fantasma simultáneamente.

**Originally considered, kept after re-verification:** `integration_logs` + `log_integration_event()` + `logIntegration()`. Initial exploration reported zero callers, which would have made it deadweight. A second-pass TS typecheck during execution surfaced three real callers in `apps/web/lib/email/index.ts` (`sendEmail()` logs every Resend call: success, error, and exception paths, with `durationMs`). Tracking external API latency and outcomes is a real, day-one value-add for the template. Kept as-is.

El template es forkable y debe alinearse con el principio del repo: cada artefacto debe servir a una fork desde el día uno, o no estar. Removemos lo que no se usa o está roto; mantenemos lo que sí está cableado y aporta.

## Decision

Remover dos features del baseline; mantener el tercero con su cobertura corregida:

1. **`stripe_webhook_events` + `check_and_record_webhook_event()` RPC**: DROP table + RPC en migration `20260518221649_drop_dead_logging_features.sql`. Eliminar `supabase/functions/_examples/stripe-webhook/` por completo. Limpiar cross-references en otros ejemplos.
2. **`logAIUsage` + `ai_usage_logs`**: quitar función y type del código de aplicación. La RPC nunca existió en la base, así que no hay migration que crear.
3. **`integration_logs` + `log_integration_event()` + `logIntegration()`** se mantiene. Tres callers reales en `apps/web/lib/email/index.ts` (success/error/exception del send de Resend con `durationMs`). El sistema sí estaba sirviendo desde el día uno; solo nuestra exploración inicial lo pasó por alto.

Spec del `stripe_webhook_events` scaffold preservado en project memory del autor para reinstalación on-demand si una fork concreta adopta Stripe.

## Consequences

### Positive

- **Template más coherente con su descripción.** "Auth-only" en CLAUDE.md ahora encaja con el schema real.
- **Una bug latente menos.** `logAIUsage()` ya no falla silenciosamente cada prompt.
- **Menos work para forks que adopten Stripe.** Crean su propio idempotency ledger acoplado a su modelo de subscripciones, no heredan un scaffold genérico que después tienen que reescribir.
- **Reaffirmación del precedent**: code en el template debe servir a forks desde el día uno; lo demás vive en project memory hasta que aparezca un caller real.

### Negative

- **Stripe scaffold como referencia pedagógica se pierde del repo.** Mitigación: el pattern de idempotency ledger (UNIQUE constraint + `INSERT ... ON CONFLICT DO NOTHING`) está documentado en `agent-os/standards/integrations/stripe-integration.md` y `agent-os/standards/supabase/serverless-webhook-reliability.md`.

### Neutral

- `integration_logs` permanece. La filosofía "tablas separadas por propósito" de ADR-0001 sigue válida tal cual.

## Validations performed before merging

- No FK constraints apuntaban a `stripe_webhook_events` (grep en migrations).
- No hay seed (`supabase/seed.sql`) ni test fixtures que poblaran la tabla.
- No hay callers de `check_and_record_webhook_event`, `logAIUsage` o `log_ai_usage_event` después de remover el scaffold de Stripe y la función fantasma.
- Migration aplicada localmente vía `supabase db reset --local`; types regenerados con `pnpm supabase:gen:types`. `integration_logs` y `log_integration_event` permanecen (3 callers reales en email module). `stripe_webhook_events`, `check_and_record_webhook_event`, y `log_ai_usage_event` confirmados ausentes.
- AI chat sigue funcionando; ya no llama al RPC fantasma.
- `apps/web/lib/email/index.ts` sigue logueando cada send de Resend a `integration_logs` (success, error, exception con `durationMs`).

## Lessons learned

La primera exploración del codebase reportó "cero callers de `logIntegration`" cuando en realidad había 3 (en `apps/web/lib/email/index.ts`). El error se atrapó en Phase 5 cuando `tsc --noEmit` no pasó tras dropear la función. **Conclusión para futuros cleanups:** verificar callers con `grep` directo en todo `apps/` y `supabase/functions/` antes de tomar la decisión de quitar, no solo confiar en el reporte de un sub-agente exploratorio. Un `tsc --noEmit` previo al commit habría atrapado el mismo error sin un rollback durante execution.

## Reversibility

Reversible. Specs completos (DDL de tabla, RPC `check_and_record_webhook_event`, índices, RLS, grants, tipo TypeScript, callsites intended) del scaffold de Stripe preservados en project memory del autor (`~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/removed-features-knowledge.md`). Reinstalación: ver el archivo de specs y seguir el proceso "Cómo reinstalar uno".
