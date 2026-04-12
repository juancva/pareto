# Auto-suggest /web-qa

After completing `/full-review` or `/full-review-loop` (when they finish and present their report to the user), check if `/web-qa` would add value.

## When to suggest

Suggest `/web-qa` when ALL of these are true:
1. The diff includes UI-relevant files (`.tsx`, `.jsx`, `.css`, `.html`, `.dart`, or route files)
2. The project has a web frontend (not a pure backend, CLI tool, or library)
3. `/web-qa` was NOT already run in this session

## How to suggest

Brief, non-blocking suggestion at the end of the review report:

```
Want to check real Lighthouse scores? Run `/web-qa` for performance, a11y, SEO,
and CWV metrics against your running app.
```

If the diff touches shared UI components (design system, layout, theme), also suggest:
```
Shared UI components changed. Consider `/visual-qa --regression` to compare against baselines.
```

## When NOT to suggest

- Documentation-only changes
- Backend-only changes (DB, edge functions, RPC, no UI files)
- Config-only changes (.env, package.json scripts, CI)
- The user explicitly skipped QA ("ship it", "no need to test")
- `/web-qa` already ran in this conversation
