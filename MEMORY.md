# Blueprint (project memory for AI)

Short-lived facts and reminders that are easy to miss when skills are long or session context is thin.

## Backend Layer Selection

Hierarchy: RPC > Edge Function > Route Handler > Server Action. Webhooks always in Edge Functions (rollback-safe). AI streaming in Route Handlers (Vercel AI SDK + Gateway). Server Actions only if they pass the 2-year web-only test. Full: `agent-os/standards/global/backend-layer-selection.md`, ADR: `docs/decisions/0062-backend-layer-selection.md`.

## `/thread-end` and `/session-end` vs documentation

- These flows **do not** spell out every doc file. When they say run **`/update-docs`**, that skill is the full checklist (inventory, app-snapshot, CHANGELOG, etc.).
- This repo is a **forkable boilerplate**: `/update-docs` **Phase 5.7** (skill `update-docs` in `~/.claude/skills/`) is not optional for “counts only”. It includes:
  - `docs/product/template-capabilities.md` (sections + verification counts when relevant)
  - **Value proposition / fork narrative**: intro and “why this template” bullets must match what actually ships
  - **Root `README.md`** must stay consistent with `template-capabilities.md` when the public pitch changes
- If a session only mentions “sync docs” or “inventory”, still apply Phase 5.7 when code changed template-facing behavior or when `template-capabilities.md` / `README.md` were edited.
