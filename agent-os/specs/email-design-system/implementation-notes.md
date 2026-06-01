# Implementation Notes: email-design-system

Plan: agent-os/specs/email-design-system/plan-status.yml
Spec: ~/.claude/plans/no-yo-creo-que-tranquil-turtle.md
Started: 2026-05-31

## Design decisions

### Fase 0 completada — Mapeo de caminos de envío

| Email | Trigger | Adapter | Template | Estado |
|---|---|---|---|---|
| welcome | POST /api/auth/post-signup-email | Node sendEmail() React Email | templates/welcome.tsx | VIVO |
| recovery | Supabase Auth nativo | SMTP GoTrue | supabase/templates/recovery.html | VIVO |
| email_change | Supabase Auth nativo | SMTP GoTrue | supabase/templates/email_change.html | VIVO |
| confirmation | Supabase Auth nativo | SMTP GoTrue | supabase/templates/confirmation.html | VIVO |
| magic_link | Supabase Auth nativo | SMTP GoTrue | supabase/templates/magic_link.html | VIVO |
| password-reset.tsx | (nadie lo importa) | - | apps/web/lib/email/templates/password-reset.tsx | HUÉRFANO SEGURO |
| email-change.tsx | (nadie lo importa) | - | apps/web/lib/email/templates/email-change.tsx | HUÉRFANO SEGURO |

### @react-email/render: DISPONIBLE SIN INSTALAR NADA
render() viene con @react-email/components@1.0.10 como dep transitiva.
Soporta plainText: true para generar plain-text simultáneamente.
Decisión: Opción A (usar render() disponible, cero deps nuevas).

### ADR-0111: SMTP-templates deliberado, no migrar a Hook
Pareto delega auth emails a GoTrue SMTP intencionalmente para heredar anti-enumeration + token handling.
Solo welcome va por sendEmail() porque necesita branding dinámico desde app_settings.
No hay intención de migrar a Send Email Hook.

### Plain-text: campo text falta en ambos adapters
Node adapter (apps/web/lib/email/index.ts): SendEmailOptions solo tiene react, no text.
Deno adapter (supabase/functions/_shared/email.ts): SendEmailParams solo tiene html, no text.
Acción Fase 2: agregar text?: string a ambos (ADR-0080: mismo PR).
Generación: render(component, { plainText: true }) en el Route Handler antes de sendEmail().

### Tests: ninguno necesita actualización por repurpose de huérfanos
email-change.spec.ts: prueba GoTrue flow via Mailpit, no el template React.
admin-user-actions.test.ts: prueba sendPasswordResetEmailAction (GoTrue), no el componente.
trigger-welcome-email.test.ts: prueba el Route Handler via fetch, desacoplado del template.

### Fase 4 — Brand type asymmetry: logoUrl/postalAddress return undefined, not ""
logoUrl and postalAddress return `undefined` (never `""`) when absent or empty. This
differs intentionally from supportEmail which returns `""`. Reason: EmailLayout renders
`<Img src="">` (a broken image request) if passed an empty string; undefined causes the
logo branch to be skipped entirely. supportEmail returning "" is historical and stable
across many call sites — changing it would be a larger breaking change.

### Fase 4 — Wordmark header in GoTrue templates replicates wordmarkStyle from EmailLayout
GoTrue templates do not reuse EmailLayout (confirmed deviation from Fases 0-3; drift-safe
because GoTrue HTML is baked at build time, not rendered at runtime). To keep visual
consistency, the wordmark header in each GoTrue template copies the same inline style as
wordmarkStyle in EmailLayout: fontSize 20px, fontWeight bold, COLOR_TEXT_PRIMARY, margin
0 0 24px. This is intentional duplication (2 files, single pattern) rather than shared
abstraction to preserve GoTrue's build-time rendering independence.

### Fase 4 — welcomeSubject() extracted to welcome.tsx, imported by route.ts
Subject string "Welcome to ${appName}" was previously duplicated in route.ts and implicit
in the email copy. Extracted as `welcomeSubject(appName: string): string` exported from
templates/welcome.tsx. Route.ts imports it to keep the subject co-located with the
template. Confirmed <= 60 chars: "Welcome to Pareto" = 17 chars.

### Fase 4 — L2-06 postal address: optional, CAN-SPAM documented in standard
postalAddress is optional in both EmailLayout and WelcomeEmail. When absent, the footer
omits the physical address. GoTrue templates do not receive postalAddress (wordmark only,
no logo or postal). Decision documented in transactional-email-templates.md Subjects SSoT
section. Fork owners who send commercial email must set postal_address in app_settings.

## Deviations

### Fase 2-3 consolidadas en worktree limpio (no merge de worktrees contaminados)
Los worktrees auto-aislados (a5a4, a06e) se branchearon de HEAD viejo y clobbearon el production-guard
de `from` en ambos adapters (`?? "Pareto <noreply@example.com>"`). Porteé solo los archivos delta
limpios a un worktree fresco desde dev y apliqué los deltas `text?` a mano preservando el guard.
Lección: artefactos en worktree auto-aislado deben validarse vs dev antes de merge (gotcha conocido).

### GoTrue templates NO usan EmailLayout (solo comparten tokens)
Las 4 plantillas GoTrue (password-reset/email-change/confirmation/magic-link) importan
@react-email/components directo + tokens de styles.ts, en vez de reusar EmailLayout. Fase 3 corrió en
paralelo sin acceso a los componentes de Fase 2. Resultado: tokens compartidos (sin drift de color/radius)
pero estructura de layout duplicada. Follow-up should-fix: refactorizar las 4 a EmailLayout.

### Fase 4 — seed.sql ON CONFLICT behavior for new keys
The existing app_settings INSERT uses ON CONFLICT DO UPDATE SET value = EXCLUDED.value.
The two new rows (logo_url, postal_address) are added to the same VALUES block, so they
inherit the same conflict behavior. This means running `supabase db reset` on an existing
db will overwrite logo_url and postal_address to empty string. This is correct for a
template boilerplate where seed data should be idempotent.

## Tradeoffs

## Open questions

### [RESUELTO 2026-05-31] Fuente real del HTML GoTrue: tsx agregado, Estrategia A activa
Decisión /decide-for-me: Opción A (agregar tsx devDep). Aplicado en commit 36ab3ab3 (dev).
Verificado: `build-auth-templates.sh` ahora usa Estrategia A (render desde React Email); los 4 .html
se hornean DESDE los componentes con {{ .ConfirmationURL }} intacto y tokens de styles.ts aplicados
(bg #f6f9fc, card #ffffff, radius 8px). Los .html.tmpl quedan como fallback documentado (Estrategia B)
para forks sin deps instaladas. La unificación es efectiva.

### [RESUELTO 2026-06-01] Fase 4 — GoTrue wordmark vs logo/postal
Decisión cerrada con el usuario: GoTrue = solo wordmark (appName text). Logo y postal van solo
en welcome via getBrand. Razón: emails de seguridad recomiendan text-first (clientes bloquean
imágenes remotas); zero plumbing en scripts de bake. Documentado en plan Fase 4.

### Code review (opus, read-only) — dev verificado
0 críticos. from production-guard sin regresión en ambos adapters. text? parity OK. WelcomeEmail firma
intacta. Fixes aplicados: dark-mode alineado al standard (content="light dark" + plural), nit comment.
Deviation aceptada: las 4 GoTrue no reusan EmailLayout (solo tokens), drift-safe.
