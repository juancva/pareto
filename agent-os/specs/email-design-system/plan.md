# Plan: Email Design-System + Tooling (Pareto)

> Boilerplate forkable. Objetivo: UN sistema de diseño de email compartido (DRY), contenido limpio
> y moderno (Matte adaptado), y tooling de ecosistema (standards + 2 skills + wiring de review).
> Bar: Staff-grade Pareto. Code-as-Context for the future. KISS > YAGNI > DRY.

## Decisiones (locked por el usuario)

1. **Base diseño:** Matte ADAPTADO. Lenguaje visual Matte (card redondeada generosa, headings
   expresivos, espaciado cálido, botón `--primary`, feel editorial) PERO el "hero" por defecto es
   un **header de marca limpio** (logo + wordmark sobre tokens), NO imagen decorativa. Slot de hero
   OPCIONAL en `EmailLayout` para marketing. Razón: deliverability + hosting + brand-specific.
2. **Arquitectura:** Email design-system COMPARTIDO. UN `EmailLayout` (brand header + card + footer)
   + primitivos (`EmailButton`, `EmailHeading`, `EmailText`, `EmailFooter`) + tokens conectados desde
   `styles.ts`. Cada email = solo contenido. Refactor de los 3 React Email. Sync de los GoTrue HTML
   desde los MISMOS tokens (hoy mantenidos a mano = riesgo de drift).
3. **Contenido:** pass de copy (subject/body/logo/footer) en los emails. Header de marca, footer
   compliant (CAN-SPAM postal opcional via prop), centralizar subjects.
4. **Skills:** (a) skill de diseño/build user-level + duplicado al template, DELGADO (puntero al
   standard, no duplica `react-email`); (b) `/email-review` nuevo via `/skill-creator` (revisa lógica
   de envío + contenido/código del email), floor 90+, pasa skill-audit; (c) wiring: `/full-review` y
   `/full-review-loop` auto-dispatch cuando el diff toca `apps/web/lib/email/**`,
   `supabase/templates/**`, o `supabase/functions/_shared/email.ts` + `supabase/functions/send-email/**`.
5. **Standards (SSoT, primero):** `frontend/transactional-email-templates` (el design-system; hoy es
   un link roto referenciado por `integrations/transactional-email`) + `integrations/email-template-quality`
   (checklist de review). ADR-0121 registra la decisión + adaptación de Matte.

## Restricciones invariantes

- **ADR-0080 two-adapter parity:** cualquier cambio de semántica en envío llega a `apps/web/lib/email/index.ts`
  (Node) Y `supabase/functions/_shared/email.ts` (Deno) en el mismo ciclo.
- **Protect pre-built code:** Supabase Auth / GoTrue / Resend SDK = nivel 3. No tocar lógica sin aprobar.
- **Forkable:** nada brand-specific hardcoded; todo via props/tokens. Placeholders sustituibles.
- **No romper:** `post-signup-email/route.ts` importa `WelcomeEmail`; `config.toml` apunta a los HTML.
  Caller analysis antes de renombrar exports o mover archivos.

## execution_strategy

```yaml
execution_strategy:
  base_branch: dev
  branch_naming: "feat/phase-{id}-{slug}"
  worktree_path_template: "trees/phase-{id}/"
  parallelism_max: 2
  port_base: 3000
  merge_target: dev
  release_target: main
  worktreeinclude: ".worktreeinclude"
```

> Fase 0 (mapeo) corre en main thread, read-only. Fase 1 (standards SSoT) es bloqueante: todo lo
> demás se construye contra ella. Fases 2 y 3 pueden ir en paralelo (React Email vs GoTrue HTML, files
> disjuntos) una vez exista el token-SSoT de 2A. Fases 5 (skills) y 6 (wiring) dependen de la 1.
> PRs contra `dev`. Worktree por fase cuando toca 3+ files.

---

## Fase 0 — Mapeo de caminos de envío (read-only, main thread)

**Por qué:** se detectaron 3 superficies posibles (welcome Route Handler, `send-email` Edge Function
con adaptador Deno, y SMTP templates GoTrue). Construir sin saber cuál está vivo arriesga tocar código
muerto o romper el path real.

- **Tareas:**
  - Trazar qué dispara cada email hoy: welcome, confirmation, recovery, magic_link, email_change.
  - Determinar si `supabase/functions/send-email/index.ts` (Send Email Hook) está conectado en
    `config.toml` (`[auth.hook.send_email]`) o si los emails de auth van por SMTP+templates HTML.
  - Confirmar si el adaptador Deno se usa solo para `send-email` o para más.
  - Output: tabla `email → trigger → adapter → template file` en `implementation-notes.md`.
- **files_owned:** (ninguno; read-only)
- **standards:** `review-foundations-axis`
- **smoke_checkpoint:** "Tabla de caminos documentada en implementation-notes.md; usuario confirma"
- **review_tier:** light
- **reuse:** N/A (discovery)

---

## Fase 1 — Standards SSoT + ADR (bloqueante)

- **Tareas:**
  1. `/create-agentos-standard` → `agent-os/standards/frontend/transactional-email-templates.md`:
     EmailLayout (brand header + card + footer), tokens desde `styles.ts`, Matte adaptado, slot hero
     opcional, regla "header de marca por defecto, NO imagen", radius/colores via tokens, dark-mode
     posture, estructura de un email = contenido slotteado. Llena el link roto de `transactional-email`.
  2. `/create-agentos-standard` → `agent-os/standards/integrations/email-template-quality.md`:
     checklist de review (deliverability, dark mode, quirks Outlook/Gmail, inline CSS, subject <=60 +
     preview text, spam triggers, a11y, ADR-0080 two-adapter parity, CAN-SPAM footer, plain-text part).
  3. Evaluar/extender `integrations/transactional-email.md` para apuntar a los dos nuevos (sin duplicar).
  4. ADR-0121: decisión de email design-system + adaptación de Matte (por qué no hero por defecto).
  5. `/index-standards` para regenerar `index.yml`.
- **files_owned:** `agent-os/standards/frontend/transactional-email-templates.md`,
  `agent-os/standards/integrations/email-template-quality.md`,
  `agent-os/standards/integrations/transactional-email.md`, `agent-os/standards/index.yml`,
  `docs/decisions/0121-email-design-system.md`
- **standards:** `review-foundations-axis`, `global/change-burden-of-proof`, `integrations/transactional-email`
- **smoke_checkpoint:** "/index-standards OK; grep confirma los 2 standards indexados; ADR-0121 existe"
- **review_tier:** medium
- **reuse:** EXTEND `integrations/transactional-email.md` (existe); NEW los 2 standards (slots vacíos)

---

## Fase 2 — Email design-system (React Email) + refactor

- **Tareas (2A primero, luego 2B):**
  - **2A** Crear `apps/web/lib/email/components/`: `EmailLayout.tsx` (brand header logo+wordmark, card,
    footer, slot `hero?` opcional), `EmailButton.tsx`, `EmailHeading.tsx`, `EmailText.tsx`,
    `EmailFooter.tsx`. TODOS consumen `styles.ts` (token SSoT). Props de marca (appName, logoUrl?,
    supportEmail?, postalAddress?). `PreviewProps` para `react-email` preview.
  - **2B** Refactor `welcome.tsx`, `password-reset.tsx`, `email-change.tsx` → componer con
    `EmailLayout` + primitivos. Eliminar los objetos de estilo inline duplicados. Mantener exports
    (`WelcomeEmail`, etc.) intactos para no romper `post-signup-email/route.ts` (caller analysis).
- **files_owned:** `apps/web/lib/email/components/**`, `apps/web/lib/email/templates/welcome.tsx`,
  `apps/web/lib/email/templates/password-reset.tsx`, `apps/web/lib/email/templates/email-change.tsx`,
  `apps/web/lib/email/styles.ts`
- **standards:** `review-foundations-axis`, `frontend/transactional-email-templates`,
  `frontend/accessibility-baseline`, `global/dev-principles`, `frontend/tailwind-design-tokens` (inline hex para email)
- **smoke_checkpoint:** "npx tsc --noEmit && pnpm lint; npx react-email preview render OK de los 3; diff -> 0 estilos duplicados"
- **review_tier:** medium
- **reuse:** REUSE `styles.ts` (existe, hoy huérfano); NEW `EmailLayout` + primitivos

---

## Fase 3 — Sync GoTrue HTML desde tokens (paralela a Fase 2 tras 2A)

- **Tareas:**
  - Hacer que los 4 templates GoTrue (`confirmation`, `recovery`, `magic_link`, `email_change`)
    deriven del MISMO token-SSoT que React Email (mismos colores/radius/estructura visual). Opciones a
    evaluar: (a) generar el HTML desde un partial/script que lea los valores de `styles.ts`, o
    (b) `@react-email/render` para producir el `.html` baked desde un componente compartido. Elegir la
    más simple que mantenga `{{ .ConfirmationURL }}` de GoTrue intacto.
  - Actualizar `build-auth-templates.sh` si cambia el flujo de bake. Mantener `.html` baked gitignored,
    `.html.tmpl`/source tracked.
  - Si Fase 0 confirma que `send-email` hook renderiza estos templates (no SMTP), ajustar ahí en su lugar.
- **files_owned:** `supabase/templates/**`, `.claude/skills/setup-providers/scripts/build-auth-templates.sh`
  (y `supabase/functions/send-email/**` SOLO si Fase 0 lo marca como el path vivo)
- **standards:** `review-foundations-axis`, `frontend/transactional-email-templates`,
  `integrations/email-template-quality`, `supabase/auth-hooks` (si hook vivo), ADR-0080
- **smoke_checkpoint:** "build-auth-templates.sh corre; los 4 .html renderizan; visual paridad con React Email; {{ .ConfirmationURL }} preservado"
- **review_tier:** medium
- **reuse:** REUSE `build-auth-templates.sh`; token-SSoT de Fase 2A

---

## Fase 4 — Contenido (copy / logo / footer / subjects)

- **Tareas:**
  - Pass de copy en los emails (welcome, reset, email-change, confirmation, magic_link): claros,
    modernos, un CTA primario, preview text por email.
  - Header de marca con logo en todos (via prop `logoUrl?`, fallback wordmark).
  - Footer compliant: support, dirección postal opcional (prop), "ignora si no fuiste tú" donde aplica.
  - Centralizar subjects: welcome subject hoy en `route.ts`, GoTrue en `config.toml`. Documentar el
    SSoT de subjects (no necesariamente moverlos, pero dejar claro dónde vive cada uno).
- **files_owned:** `apps/web/lib/email/templates/**`, `supabase/templates/**`,
  `apps/web/app/api/auth/post-signup-email/route.ts` (solo string del subject), `supabase/config.toml` (subjects)
- **standards:** `review-foundations-axis`, `integrations/email-template-quality`,
  `integrations/transactional-email`, `frontend/auth-success-anti-enumeration` (copy de email-change/magic)
- **smoke_checkpoint:** "Preview de cada email revisado; subjects <=60 chars; preview text presente; sin PII/secretos en copy"
- **review_tier:** medium
- **reuse:** N/A (contenido sobre estructura de Fases 2-3)

---

## Fase 5 — Skills (paralela a Fase 4; depende de Fase 1)

- **Tareas:**
  - **5A** Skill de diseño/build de email, DELGADO. user-level `~/.claude/skills/email-design/` +
    duplicado a `.claude/skills/email-design/` en el template. Vía `/skill-creator`. Contenido: puntero
    a `frontend/transactional-email-templates` + cómo componer con `EmailLayout` + restricción ADR-0080
    + sync GoTrue. NO duplica el skill `react-email` genérico (cita change-burden-of-proof). Floor 90+.
  - **5B** `/email-review` (user-level) vía `/skill-creator`. Dos capas: (i) lógica de envío
    (idempotencia, rate-limit, two-adapter parity, logging append-only `email_logs`, auth del route),
    (ii) contenido/código (a11y, dark mode, Outlook/Gmail quirks, inline CSS, subject+preview length,
    spam triggers, deliverability, CAN-SPAM). Floor 90+. `/skill-audit` PASS (sin riesgos T1-T12).
  - Cross-ref: registrar ambos en MEMORY.md + ecosystem dashboard (`sync-ecosystem-dashboard`).
- **files_owned:** `~/.claude/skills/email-design/**`, `.claude/skills/email-design/**`,
  `~/.claude/skills/email-review/**`
- **standards:** `review-foundations-axis`, artifact-quality-rubric (skills), change-burden-of-proof,
  `integrations/email-template-quality` (fuente del checklist de 5B)
- **smoke_checkpoint:** "/artifact-scorer ambos skills >=90; /skill-audit email-review = PASS; descriptions <=1024 char; aliases presentes"
- **review_tier:** medium
- **reuse:** REUSE skill `react-email` (no duplicar); REUSE agent `email-specialist` (existe) como posible dispatch target de 5B

---

## Fase 6 — Wiring de review + docs/inventory

- **Tareas:**
  - Wire `/full-review` y `/full-review-loop`: auto-dispatch `/email-review` (o `email-specialist`
    como email-reviewer) cuando el diff toca `apps/web/lib/email/**`, `supabase/templates/**`,
    `supabase/functions/_shared/email.ts`, `supabase/functions/send-email/**`. Editar la lógica de scope
    detection de esas skills.
  - Actualizar `docs/features/email/**` (incluye `templates/react-email.md` que estaba como scaffold),
    `docs/architecture/technical-inventory/` (nuevos componentes), CHANGELOG.
  - Verificar rules de sync existentes: `.claude/rules/email-integration-sync.md` sigue válida; agregar
    `EmailLayout`/componentes al radar si hace falta.
- **files_owned:** `~/.claude/skills/full-review/**` (o `.claude/`), `~/.claude/skills/full-review-loop/**`,
  `docs/features/email/**`, `docs/architecture/technical-inventory/**`, `CHANGELOG.md`
- **standards:** `review-foundations-axis`, `standards-injection-coverage`, DAC docs-guidelines
- **smoke_checkpoint:** "Crear diff dummy en lib/email; verificar que /full-review propone email-review; docs/index.yml sin links rotos"
- **review_tier:** light
- **reuse:** REUSE skills full-review existentes (editar scope, no recrear)

---

## Riesgos / Pre-mortem corto

- **Drift GoTrue vs React Email:** el design-system no garantiza sync si no hay un token-SSoT único.
  Mitigación: Fase 2A define el SSoT y Fase 3 deriva de él (no copia manual).
- **send-email hook vs SMTP confusión:** Fase 0 lo resuelve antes de tocar.
- **Romper welcome:** mantener export `WelcomeEmail` y firma de props; caller analysis en 2B.
- **Over-tooling:** el skill de diseño es delgado a propósito; si en review se ve que duplica
  `react-email`, fusionar en vez de mantener dos.
- **Email clients:** preview en react-email no garantiza Outlook. `/email-review` (5B) cubre el gap.
