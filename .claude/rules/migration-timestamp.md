---
paths:
  - "supabase/migrations/**"
---

# Migration Timestamp — MUST Use Real UTC

When creating or naming a file in `supabase/migrations/`:

## Action

**ALWAYS** generate the timestamp by running this command via Bash tool:

```bash
date -u +%Y%m%d%H%M%S
```

**NEVER** type, fabricate, or invent a timestamp manually. The AI tendency to generate round numbers (e.g., `040000`, `050000`, `032200`) instead of running the command is a known failure mode that causes timestamp collisions.

**Note:** A real `date -u` output CAN end in `00` (e.g., `011600`) — that's valid if the command was actually executed. The red flags are **hour-round patterns** (`040000`, `050000`, `060000`) or **sequences with exact minute intervals** (`032200`, `032300`, `032400`) which indicate fabrication. When reviewing, check that the Bash tool was called — don't reject a timestamp solely because it ends in `00`.

## Multiple migrations in one task

Run `date -u +%Y%m%d%H%M%S` separately for each file with `sleep 1` between them to ensure unique timestamps:

```bash
TS=$(date -u +%Y%m%d%H%M%S) && echo $TS  # use for first migration
sleep 1
TS=$(date -u +%Y%m%d%H%M%S) && echo $TS  # use for second migration
```

## Applies to

All agents that create migrations: migrator, supabase-specialist, builder, or any other.
