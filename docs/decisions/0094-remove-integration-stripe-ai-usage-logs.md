# ADR-0094: Remove integration_logs, stripe_webhook_events, ai_usage_logs from template baseline

- **Status:** Accepted
- **Date:** 2026-05-18
- **Supersedes:** ADR-0001 (Four-Table Logging System) for the "four tables active" claim only. Audit + system + analytics + email remain.
- **Related:** ADR-0020 (DB-First Logging Philosophy), ADR-0022 (PostHog Optional)

## Context

The template shipped with three logging features that promised more than they delivered:

1. **`integration_logs` + `log_integration_event()` RPC + `logIntegration()`**: tabla, RPC, función wrapper, payload type y tests para tracking de llamadas a APIs externas. ADR-0001 prescribía usar este sistema para cada llamada outbound (Stripe, Resend, OpenRouter, etc.) y ADR-0020 lo reforzaba. En la práctica, **cero callers** existían en `apps/web/`, `apps/mobile/`, `packages/`, o `supabase/functions/` después de meses de desarrollo. La tabla nunca recibió una sola fila fuera de smoke tests.

2. **`stripe_webhook_events` table + `supabase/functions/_examples/stripe-webhook/`**: idempotency ledger + ejemplo de Edge Function para webhooks de Stripe. El template está documentado como "auth-only" en `CLAUDE.md` y Stripe figura en `docs/product/roadmap-ideas.md` como feature futura. El scaffold no estaba enganchado a ninguna ruta real; cualquier fork que adoptara Stripe iba a reescribir tanto el handler como el ledger según su modelo de negocio.

3. **`logAIUsage()` + `AIUsagePayload` type**: función wrapper para `log_ai_usage_event` RPC con un caller en `/api/ai/chat/route.ts` que registraba tokens y costo. **La RPC nunca se migró a la base de datos.** Cada prompt al AI chat llamaba un endpoint inexistente y fallaba en silencio porque `callRpc()` engulle errores. Era un bug latente y código fantasma simultáneamente: las funciones de logging hacen fire-and-forget, así que nadie vio el error en producción local.

El template es forkable y debe alinearse con el principio del repo: cada artefacto debe servir a una fork desde el día uno, o no estar. Mantener tres features sin callers reales aumenta la superficie de mantenimiento, confunde a quien hace fork, y deja un standard (`event-logging.md`) describiendo un sistema que no se usa.

## Decision

Remover los tres features del baseline:

1. **`integration_logs`**: DROP table + RPC en migration `20260518221649_drop_dead_logging_features.sql`. Quitar función `logIntegration`, tipo `IntegrationLogPayload`, y tests asociados.
2. **`stripe_webhook_events`**: DROP table en la misma migration. Eliminar `supabase/functions/_examples/stripe-webhook/` por completo. Limpiar cross-references en otros ejemplos.
3. **`logAIUsage` + `ai_usage_logs`**: quitar función y type del código de aplicación. La RPC nunca existió en la base, así que no hay migration que crear.

Standards actualizados para reflejar el cambio:

- `agent-os/standards/database/event-logging.md` documenta 3 tablas activas (`system_logs`, `audit_logs`, `email_logs`) + `analytics_events` como secundario a PostHog.
- `agent-os/standards/integrations/stripe-integration.md` marcado: scaffold de webhook removido del template; el pattern de idempotency ledger se preserva como referencia para forks que sumen Stripe.

Specs completos (schema SQL, firmas de RPC, tipo TypeScript, intended callers, patrón) preservados en project memory del autor para reinstalación on-demand si una fork concreta los necesita.

## Consequences

### Positive

- **Template más coherente con su descripción.** "Auth-only" en CLAUDE.md ahora encaja con el schema real.
- **Una bug latente menos.** `logAIUsage()` ya no falla silenciosamente cada prompt.
- **Menos ruido en `database.types.ts`.** Forks que regeneran tipos no ven simbología no usada.
- **Menos work para forks que adopten Stripe.** Crean su propio idempotency ledger acoplado a su modelo de subscripciones, no heredan un scaffold genérico que después tienen que reescribir.
- **Setting clear precedent**: code in template must serve forks day-one or live in project memory.

### Negative

- **Forks que querían integration tracking out-of-the-box pierden el plomo.** Mitigación: spec completo en project memory; reinstalar es ~15 min.
- **Stripe scaffold como referencia pedagógica se pierde del repo.** Mitigación: el pattern de idempotency ledger (UNIQUE constraint + `INSERT ... ON CONFLICT DO NOTHING`) está documentado en `agent-os/standards/integrations/stripe-integration.md` y `agent-os/standards/supabase/serverless-webhook-reliability.md`.
- **Un commit "limpio" no es trivial:** la app-snapshot.md y CHANGELOG necesitan actualizarse para reflejar que el conteo de "logging tables" bajó.

### Neutral

- ADR-0001 ya no representa fielmente el estado del template (decía 4 tablas, ahora son 3 activas + analytics secundaria). Esta ADR-0094 no lo supersede completo: la filosofía de "tablas separadas por propósito" sigue válida. Solo el conteo cambia.

## Validations performed before merging

- No FK constraints apuntaban a `integration_logs` ni `stripe_webhook_events` (grep en migrations).
- No hay seed (`supabase/seed.sql`) ni test fixtures que poblaran las tablas.
- No hay callers de `logIntegration`, `log_integration_event`, `logAIUsage`, `log_ai_usage_event` fuera de los archivos que tocó este pass (apps/, packages/, supabase/functions/).
- Migration aplicada localmente vía `supabase db reset --local`; types regenerados con `pnpm supabase:gen:types` y verificados (0 referencias residuales).
- AI chat sigue funcionando; ya no llama al RPC fantasma.

## Reversibility

Reversible. Specs completos (DDL de tabla, RPC, índices, RLS, grants, tipos TypeScript, callsites intended) preservados en project memory del autor (`~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/removed-features-knowledge.md`). Reinstalación: ver el archivo de specs y seguir el proceso "Cómo reinstalar uno".
