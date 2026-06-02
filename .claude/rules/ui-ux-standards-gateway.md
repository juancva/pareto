# UI/UX Standards Gateway

Project mirror of `.cursor/rules/ui-ux-standards-gateway.mdc`. Routes UI work to agent-os frontend standards so Claude Code and Cursor stay aligned.

## Trigger

Task touches UI: `apps/*/components/**`, `apps/*/app/**/*.tsx`, forms, modals, sheets, tabs, marketing pages, or layout/spacing/polish requests.

Skip: backend-only, test-only, docs-only.

## Three layers

| Layer | When | What |
|-------|------|------|
| **1. Read standards** | Before building UI | `agent-os/standards/index.yml` → relevant `frontend/*` |
| **2. Edit-time** | Writing `.tsx/.css` | `.claude/rules/design-system-enforcement.md` (path-scoped) |
| **3. Pre-merge** | UI diff review | `/standards-for-agent --mode review` + `frontend-review` |

**Inject full criteria:** `/agent-os/inject-standards frontend` or `/standards-for-agent --mode build|review <paths>`.

## Spacing decision tree (SSoT)

| Context | Form stack gap | Within section group |
|---------|----------------|----------------------|
| Full-page form | `gap-6` | `gap-2` label+input+error |
| Dialog, single section | `gap-4` | `gap-4` OK |
| Dialog + `<Separator />` (verify → change) | **`gap-6`** | **`gap-4`** |
| Page + `<Separator />` | `gap-8` | — |

Canonical: `apps/web/components/account/change-password-dialog.tsx`.  
Standards: `frontend/spacing-scale.md` (Overlay/Modal), `frontend/modal-sheet-drawer-patterns.md` (Multi-section Form Dialog).

## Minimum reads by task

- Forms: `form-patterns.md`, `spacing-scale.md`
- Overlays: `modal-sheet-drawer-patterns.md`, `spacing-scale.md`
- Settings tabs: `content-area-layout.md`, `spacing-scale.md`

Pattern library: `docs/architecture/patterns/canonical-module-patterns.md`.
