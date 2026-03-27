# Tech Stack Upgrade Sync

After upgrading a core dependency, document upgrade knowledge so AI agents can leverage new capabilities and avoid discovered gotchas.

## BAD: upgrade without knowledge sync

```bash
# Developer upgrades Next.js
pnpm update next
pnpm build  # passes
# Done! Ships without documenting anything.
# Next session: AI suggests patterns that 16.1 had but 16.2 replaced.
# QA misses new debugging tools. Builder uses old patterns.
```

## GOOD: upgrade with knowledge sync

```bash
pnpm update next
pnpm build && pnpm lint  # verify
# Then: create memory/{package}-{major}-{minor}-upgrade.md
# Then: update MEMORY.md Stack section
# Then: update docs version mentions
```

## Memory File Structure

Every upgrade memory file (`memory/{package}-{major}-{minor}-upgrade.md`) must include:

- **Gotchas Discovered**: each with "How to apply" (when this gotcha triggers in future work)
- **New Features by Agent**: categorize by beneficiary:
  - `debugger` / `/debug` skill / QA: new debugging tools, error overlays, inspector options
  - `builder` / `nextjs-specialist`: new APIs, config options, rendering patterns
  - `ui-builder` / `frontend-reviewer`: new UI capabilities, component APIs, transitions
  - `code-reviewer` / `security-reviewer`: new lint rules, security improvements
- **Lint/Build Behavior Changes**: new rules, renamed config keys, stricter enforcement
- **Files Changed**: what was modified during the upgrade (for future reference)

## What Counts as "Core Dependency"

Packages that affect how agents write or review code:
- Framework: Next.js, React, React DOM
- Backend: Supabase SDK, @supabase/ssr
- Styling: Tailwind, shadcn/ui
- Data: TanStack Query
- Payments: Stripe SDK
- Observability: PostHog
- Linting: eslint-config-next, TypeScript

Minor patch bumps (e.g., 16.2.0 to 16.2.1) with no changelog entries can skip the memory file.

## Scope

- Applies to all projects with versioned dependencies
- Triggered by the rule at `~/.claude/rules/tech-stack-awareness.md` (Trigger C)
- The rule defines WHEN to trigger; this standard defines HOW to structure the output

## Rules

- Memory file naming: `{package}-{major}-{minor}-upgrade.md` (e.g., `nextjs-16-2-upgrade.md`)
- Gotchas must include "How to apply" so future sessions know when the gotcha is relevant
- Features must be categorized by agent, not listed generically
- Update MEMORY.md Stack section immediately (stale versions cause wrong suggestions)
- See also: `global/package-management` (evaluation before adopting), `global/logging-observability` (if upgrade affects observability)
