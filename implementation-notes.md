# Implementation Notes: review-slice-1-auth

Plan: ~/.claude/plans/de-todo-el-app-async-ullman.md (Slice 1)
Started: 2026-05-22

## Design decisions

### 22:30 - PKCE flowType explicit in client.native.ts
oauth.ts asume PKCE pero createSupabaseClient (vanilla, no createBrowserClient) defaultea a "implicit" cuando flowType no se setea. Mobile OAuth potencialmente roto en silencio. Elegido: explicit `flowType: "pkce"` con comentario citando el contrato + sibling drift web (createBrowserClient default = PKCE automatico). Alternativa rechazada: dejar implicit con migracion a access_token+refresh_token parser en oauth.ts (mas codigo + diverge de createBrowserClient web). Codification: ADR + standard amend `frontend/mobile-auth-flow` pendiente Slice 8.

### 22:34 - weak_password copy aligned to validate-password.ts SSoT
errors.ts AUTH_ERROR_MESSAGES.weak_password dice "at least 6 characters" pero `PASSWORD_RULES` requiere 8 + upper + lower + number. Usuario que escribe 6 chars ve error contradictorio en validator subsiguiente. Elegido: hardcodear la misma string que `validatePassword()` retorna, comentario apuntando a la SSoT (validate-password.ts). Alternativa rechazada: importar PASSWORD_RULES desde @pareto/validators -> agregaria una dependency a @pareto/db; mas acoplamiento por una sola string. Codification: standard nuevo `global/password-policy-copy` (slice 8) que documenta el dual-SSoT issue.

### 22:35 - Mobile update-password placeholder ASCII 8-char hint
Placeholder decia "At least 6 characters" -> misma divergencia. Elegido: "8+ chars, upper, lower, number" (ASCII corto, fit en input width).

## Deviations

None this iteration.

## Tradeoffs

- Hardcoding `weak_password` copy vs importing PASSWORD_RULES: ganado simplicidad de @pareto/db (sin nueva dep), perdido auto-sync if PASSWORD_RULES changes. Riesgo bajo: codigo es estable. Standard slice 8 codifica que ambos deben mantenerse en sync.

## Open questions

- ¿PUBLIC_ROUTES descendant trap (C03) debe ser fix de 1-linea (refactor isPublicRoute) o crear nuevo PUBLIC_AUTH_ROUTES exact-match? Refactor mas seguro pero mayor scope. Defer a decision separada.
- ¿Listener TOKEN_REFRESHED/SIGNED_OUT (C07) debe centralizarse en un hook nuevo (`useAuthListener`) o agregarse en cada listener existente? Standard `realtime-cleanup` ya existe; pero el patrón central listener sería un ADR. Defer a slice 4 (packages/hooks) o slice 8.
- DB criticals (C04 profiles RLS, C05 auto_create_profile EXCEPTION, C06 log_* role gate): mejor en su propia migration consolidada con smoke (supabase reset + integration tests). Defer a un commit dedicado (probablemente en otra sesión con time-box).
