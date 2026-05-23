# Handoff: Log Parameter Sanitizer

> **Origen:** docs/research/2026-05-23-build-new-reverse-engineering.md hallazgos CP-03 + SE-02
> **Tier:** 2 (DEFER que requiere worktree + tests + verification)
> **Estimacion:** S

## Objetivo

Crear `lib/logging/sanitizer.ts` que redacta campos sensibles (password, token, email, cvv, secret) antes de loguear.

## Contexto

Pareto tiene `logError()`, `logAudit()`, `logIntegration()`, `logAnalytics()` (ADR-0022) pero ninguna redacta inputs de usuario. Si un endpoint loguea el body de un request crudo, password / token / email crudo termina en `system_logs`. PII leak en server logs. Build-new tiene `config/initializers/filter_parameter_logging.rb` con lista canonical de campos: `passw`, `email`, `secret`, `token`, `_key`, `crypt`, `salt`, `otp`, `cvv`.

## Files a crear o editar

- `apps/web/lib/logging/sanitizer.ts` (nuevo): funcion `sanitize(payload, options)` que recursivamente redacta campos por lista de keys
- `apps/web/lib/logging/sanitizer.test.ts` (nuevo): tests con inputs reales (password, jwt token, email PII)
- `apps/web/lib/logging/index.ts` (editar): wrapper que llama sanitizer antes de persistir a `system_logs`

## Standards relevantes (ya existentes en Pareto)

- `agent-os/standards/global/logging-parameter-sanitizer.md` (creado en Phase v2)
- `.claude/rules/log-sanitization.md` (creada en Phase v2)
- `agent-os/standards/global/logging-observability.md`

## Estrategia

1. Crear worktree desde `dev`: `git worktree add trees/feat-log-sanitizer -b feat/log-sanitizer dev`
2. Definir lista canonical de keys a redactar (usar la del standard creado en Phase v2): `password`, `passwd`, `pwd`, `token`, `access_token`, `refresh_token`, `secret`, `api_key`, `apikey`, `private_key`, `cvv`, `ssn`, `otp`, `auth`
3. Decidir estrategia de match: substring (`passw` matches `password`, `password_confirmation`) vs exact. Recomendado substring lowercase
4. Decidir per-field redact strategy: full mask (`[REDACTED]`) para todos vs partial mask para `email` (`j**@example.com`). Empezar con full mask para todos
5. Implementar recursivo (objetos anidados, arrays)
6. Tests: input con password crudo no aparece en output, email crudo no aparece, deep nesting funciona, arrays funcionan
7. Wrap los 4 log functions (`logError`, `logAudit`, `logIntegration`, `logAnalytics`) para que llamen sanitizer antes de insert
8. Considerar update a ADR-0022 documentando decision de que campos se redactan
9. PR `feat/log-sanitizer` -> `dev`

## Agent recomendado

`nextjs-specialist` para implementar + `security-reviewer` para review final (asegura que no se escapa nada).

## Smoke checkpoint

1. Correr tests: `pnpm test -- sanitizer`
2. Test manual: en dev, hacer `logError({ password: 'secret123', email: 'user@test.com' })`, query `system_logs`, verificar que `payload` muestra `[REDACTED]` no el valor raw
3. Verificar que campos no-sensibles (ej. `userId`, `action`) NO son redactados

## Risks / decisiones tecnicas pendientes

- Decision: que campos redactar exactamente. Lista en standard ya creado pero confirmar con security-reviewer
- Decision: full mask vs partial mask para email/phone (debate de UX en debugging vs paranoia). Recomendado full
- Decision: substring match es agresivo (puede redactar campos legitimos como `password_changed_at`). Documentar limitacion
- Performance: recursivo en objetos grandes puede ser slow. Medir con payload realista
- Update potencial a ADR-0022 con decision de sanitizer (o nuevo ADR-0101 si se considera decision independiente)

## Prompt para el nuevo thread (copy-paste)

```
Objetivo: lib/logging/sanitizer.ts para Pareto que redacta password/token/email/secret antes de loguear.

Contexto: logError/logAudit/logIntegration/logAnalytics actuales no redactan PII. Risk de password crudo en system_logs.

Files:
- Crear apps/web/lib/logging/sanitizer.ts + sanitizer.test.ts
- Editar apps/web/lib/logging/index.ts para wrappear los 4 log functions
- Standard guia: agent-os/standards/global/logging-parameter-sanitizer.md
- Rule guia: .claude/rules/log-sanitization.md

Estrategia:
1. Worktree: git worktree add trees/feat-log-sanitizer -b feat/log-sanitizer dev
2. Lista canonical de keys: password, passwd, pwd, token, access_token, refresh_token, secret, api_key, cvv, ssn, otp, auth
3. Match substring lowercase (redacta password_confirmation tambien)
4. Full mask [REDACTED] para todos (empezar simple)
5. Recursivo en objetos anidados + arrays
6. Tests con inputs reales (password, JWT, email PII)
7. Wrap los 4 log functions
8. Smoke: logError({ password: 'x' }) muestra [REDACTED] en system_logs

Risks: substring match agresivo (puede falso positivar), performance en payloads grandes, decision full vs partial mask.

Considerar update a ADR-0022 con decision de campos redactados.
Delegar a nextjs-specialist + review por security-reviewer.
```
