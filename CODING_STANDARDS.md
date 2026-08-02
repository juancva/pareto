# Coding Standards

> **Purpose:** discovery bridge for review sub-agents (e.g. `/code-review`).
> Sub-agents do NOT inherit skills, so this file points them at the standards that
> otherwise live only in auto-invoked skills. Humans/agents in the main thread should
> rely on the `standards` + `project-standards` skills directly; this file is the
> machine-readable index for anything that spawns a sub-agent.

## Project mechanism (SSoT: `project-standards` skill)

The concrete HOW for this stack (Next.js + Supabase + Expo monorepo) lives as plain
Markdown under `.claude/skills/project-standards/reference/`.

**When reviewing:** read `.claude/skills/project-standards/SKILL.md` (the router; it lists the
current reference docs and when each applies), then load the `reference/*.md` files relevant to
the diff and verify against them. Do NOT hardcode the file list here — the skill's own router is
the source of truth and may grow or shrink over time.

Path-specific edit-time nets live in `.claude/rules/*` (mirror of the reference docs). If a diff
contradicts a documented pattern, cite the reference file + the rule.

## Universal principles (SSoT: user-level `standards` skill)

Portable, stack-independent discipline. The skill lives OUTSIDE this repo, so a sub-agent
reaches it by **absolute path** — this works for local review; a cloud runner cannot reach it
and falls back to the inlined anchors below + `/code-review`'s Fowler baseline.

**When running locally:** read `~/.agents/skills/standards/SKILL.md` (the router; it lists the
current reference docs and when each applies), then load the `reference/*.md` files relevant to
the diff and verify against them. Do NOT hardcode the file list here — the skill's own router is
the source of truth and may grow or shrink over time.

## Inviolable anchors (cloud-safe subset; SSoT: user-level `standards` skill)

Mirrored inline so they bind even in cloud review where the absolute paths above are
unreachable. Treat any breach as a **hard violation**, never a judgement call:

- **RLS INSERT/UPDATE parity.** Every table with RLS needs INSERT *and* UPDATE policies. A
  missing one is privilege escalation, not an oversight.
- **Least privilege, default restrictive.** Grants and policies deny by default.
- **Never trust the frontend.** All authorization/validation happens server-side (RPC/RLS),
  never in client code alone.
- **Realtime by default (MANDATORY).** Every mutable-data UI must use Supabase Realtime.
  Skipping requires the comment `// realtime: skipped: {reason}: authorized by {name} on {date}`.
- **`logError()` in every try/catch.** No swallowed errors.
- **Never commit secrets.** Keys/tokens live in env, never in the diff.
- **Stripe webhooks:** verify signature + prevent replay.

## Review order

1. **Project mechanism** — always readable (in-repo). Cite reference file + rule on any breach.
2. **Universal principles** — read via absolute path when running locally; skip only if the
   path is unreachable (cloud), where the inlined anchors + Fowler baseline cover the floor.
3. **Inviolable anchors** — always enforced, everywhere, as hard violations.
