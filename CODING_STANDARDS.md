# Coding Standards

Before planning, writing or reviewing, read [PROJECT_STANDARDS.md](PROJECT_STANDARDS.md)
and follow the topic references relevant to the work. This project guidance is available
in any checkout.

Path-specific editing rules in `.claude/rules/` also apply.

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

- **Authorization parity.** Keep direct table writes denied (ADR-0140). Enforce ownership and permissions
  on every exposed read and write, including both creation and updates. See [RPC and RLS](docs/standards/supabase-rpc-rls.md).
- **Least privilege, default restrictive.** Grants and policies deny by default.
- **Never trust the frontend.** All authorization/validation happens server-side (RPC/RLS),
  never in client code alone.
- **Realtime by default (MANDATORY).** Every mutable-data UI must use Supabase Realtime.
  Lint rejects a read by another path. Skipping needs the owner's approval, recorded in
  `packages/hooks/src/reads/exceptions.ts`.
- **Report once.** A catch that handles an error calls `logError()`. A catch that rethrows preserves `cause` and leaves reporting to the boundary.
- **Never commit secrets.** Keys/tokens live in env, never in the diff.
- **Stripe webhooks:** verify signature + prevent replay.

## Review order

1. **Project mechanism** — always readable (in-repo). Cite reference file + rule on any breach.
2. **Universal principles** — read via absolute path when running locally; skip only if the
   path is unreachable (cloud), where the inlined anchors + Fowler baseline cover the floor.
3. **Inviolable anchors** — always enforced, everywhere, as hard violations.
