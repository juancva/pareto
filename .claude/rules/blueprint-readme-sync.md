---
paths:
  - /Users/juancamilovasquezardila/code/blueprint/**
---

# Blueprint README Sync

When working in the Blueprint project and a capability changes, remind to update README.md.

## Trigger

You just completed one of:
- A new feature via `/ship-feature`
- A new migration (`supabase/migrations/*.sql`)
- A new standard added to `agent-os/standards/`
- A new component, hook, or RPC function
- A security fix or performance improvement
- A new integration or provider

## Action

Surface as non-blocking reminder:

```
[readme-sync] New capability added: "{description}".
Update README.md:
- "What You Get" section (add bullet or update count)
- Comparison table (if this differentiates from alternatives)
- Tech Stack table (if new dependency)
- Current State & Roadmap (if planned feature now shipped)
Want me to update it?
```

## Skip when

- Documentation-only changes
- Test-only changes (unless test count crosses a milestone)
- Refactoring with no new capabilities
- Config changes that don't affect the value proposition

## Rule behavior

- Non-blocking, ask-first
- One reminder per task, bundled at end of response
- If user declines, do not re-surface in same session
