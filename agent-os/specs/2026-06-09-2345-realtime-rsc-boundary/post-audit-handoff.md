# Handoff: post-auditoría realtime-rsc-boundary + roadmap de ecosistema

**Date:** 2026-06-11
**Worktree:** `~/code/pareto/trees/realtime-rsc-boundary` (branch `feat/realtime-rsc-boundary`, ahora **27 commits** sobre `dev`, working tree limpio, tsc 0 errores)
**Thread previo:** auditoría `/improve-codebase-architecture` ejecutada según `/tmp/handoff-audit-realtime-rsc-boundary.md`. COMPLETA.

## Resultado de la auditoría (no repetir)

- **2 candidatos de deepening RECHAZADOS con condición de reapertura registrada** en `agent-os/specs/2026-06-09-2345-realtime-rsc-boundary/implementation-notes.md` §"Post-implementation architecture audit": (1) refcount genérico en `useRealtimeChannel` (un solo adapter real; reabrir con segundo multi-mount del mismo canal), (2) factory `cachedAnonFetch` (extract-at-3; reabrir con la 3ª superficie anon tag-cached). NO re-proponer.
- **DRY sweep limpio** (cero duplicación real en nav components, listeners, seeds).
- **4 commits nuevos de fixes:** `019d80a8` (comentario muerto en use-realtime-channel.ts), `74d1e10b` (inventario: fila LegalRealtimeWatcher borrada + 4 consumer paths inexistentes corregidos), `cfb90130` (supabase-foundation.md: 5 políticas realtime.messages, migración hardening correcta, publicación vacía documentada, migraciones nuevas listadas), `97667f7b` (spec notes).
- **Hallazgo de agente refutado:** data-fetching-strategy.md SÍ cubre realtime (líneas 11/12/15/43/152/168); no tocar.
- Reporte HTML (efímero): `/tmp/architecture-review-20260611-090246.html`.

## Pendientes inmediatos

1. ~~Bullet entity-hook-ssot~~ HECHO: aplicado y commiteado (`874b3558` + mirror Cursor `96d80e80`) tras aprobación explícita del usuario (2026-06-11).
2. **Merge `feat/realtime-rsc-boundary` -> `dev` (30 commits) + PUSH: AUTORIZADOS por el usuario (2026-06-11), pendientes SOLO de que se libere el checkout principal** (`~/code/pareto`; estado de sesión paralela incierto al cierre de este thread). Secuencia para la próxima sesión, desde el checkout principal ya libre: (a) renumerar el draft untracked `docs/decisions/0132-standards-skill-system.md` a `0133-*` (colisiona con el 0132 commiteado de esta branch, cross-referenciado en standards/rules/CONTEXT.md: el draft es el barato de mover), (b) `git merge feat/realtime-rsc-boundary` en `dev`, (c) `git push` (autorización ya otorgada, no re-preguntar), (d) borrar el worktree `trees/realtime-rsc-boundary`.
3. CI radar pre-existente (ajeno a la branch): e2e `/admin redirect` rojo en `dev`.

## ROADMAP (pedido por el usuario 2026-06-11, INICIO del próximo plan de ecosistema)

> Contexto del usuario: quiere avanzar primero en el curso de Mat Pocock; estos dos ítems van ANTES de cualquier otro trabajo de ecosistema y se evalúan con `/grill-me`.

### R1. Revisar `.claude/rules/` contra el nuevo setup de skills (y posiblemente el harness)

- El reset 2026-06-09 archivó el stack custom; el tooling vivo es: skill pack Mat Pocock en `~/.claude/skills/` + plugin skills (vercel:\*, supabase:\*, claude-md-management, code-review, etc.). Las rules de proyecto (`.claude/rules/`, ver `_archive-log.md` del trim 2026-06-08) se escribieron para el stack viejo.
- **Hipótesis de 2 fases a validar con `/grill-me`:**
  - **Fase A (seguras ya):** rules que podrían acortarse o convertirse en symlink/pointer a un skill o standard que ahora cubre lo mismo (¿qué rules duplican lo que un skill del pack ya hace mejor on-demand? ¿cuáles solo repiten un standard de agent-os?).
  - **Fase B (mantener hasta tener harness):** rules de enforcement edit-time (design-system-enforcement, entity-hook-ssot, realtime-rsc-boundary, cross-platform-parity...) que hoy dependen de que el modelo las lea; podrían migrar a hooks/harness determinista (PreToolUse/PostToolUse) más adelante. Mantener como rules hasta que ese harness exista.
- Entregable sugerido de la sesión grill-me: tabla rule-por-rule {mantener / acortar / symlink / candidata-a-harness} + presupuesto de líneas always-on (budget 500/300 de documentation.md).

### R2. Reevaluar uno por uno los files de los skills nuevos

- Pasar file por file del pack Mat Pocock (`~/.claude/skills/`: grill-me, tdd, handoff, review, diagnose, improve-codebase-architecture, prototype, qa, triage, teach, writing-*, etc.) y de los plugin skills relevantes, buscando:
  - metodologías nuevas aprovechables (p.ej. LANGUAGE.md de improve-codebase-architecture ya se adoptó como vocabulario en CONTEXT.md de pareto),
  - formas más clean / más performantes / más simples que las equivalentes archivadas en `_archived/skills/` (mismos nombres, contrato distinto: no confundir),
  - concordancia con `agent-os/standards/global/software-fundamentals.md` (deep modules, interface-as-test-surface, two-adapters, etc.); divergencias = decidir si el skill se adapta, se envuelve o se adopta tal cual.
- Output sugerido: notas por skill (adoptar / adaptar / ignorar) + qué patterns suben a standards.

## Gotchas operativos (heredados, siguen vigentes)

- Una sesión por checkout; worktrees solo bajo `trees/`.
- Dev server del worktree en `PORT=3100`; `supabase status/db reset` necesitan `SEND_EMAIL_HOOK_SECRET` exportado (valor en `supabase/functions/.env`).
- Skills archivados NO existen: `/deslop`, `/full-review-loop`, `/update-docs`, `/record-decision`; usar equivalentes vivos.
- ADR de esta feature = 0132 (0131 es notifications removal).
