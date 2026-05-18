---
paths: ["packages/**/*.native.ts", "packages/**/*.native.tsx", "packages/**/*.web.ts", "packages/**/*.web.tsx", "apps/*/lib/**/*.native.ts", "apps/*/lib/**/*.web.ts"]
---

# Platform File Pair

When creating a `.native.ts(x)` or `.web.ts(x)` file in `packages/` or `lib/`, ensure the counterpart exists.

## Trigger

You just created or are about to create a file matching:

- `packages/**/*.native.ts(x)`
- `packages/**/*.web.ts(x)`
- `apps/*/lib/**/*.native.ts(x)`
- `apps/*/lib/**/*.web.ts(x)`

## Check

1. Does the counterpart file exist? (`.web.ts` needs `.native.ts` and vice versa)
2. Does a base `.ts` file exist with shared TypeScript interfaces?
3. Does the `package.json` `exports` field reference both platform files?

If any is missing, flag:

```
[improvement: should-fix] Platform file {name}.{platform}.ts created without counterpart.
Missing: {name}.{other_platform}.ts and/or {name}.ts (shared types).
Want me to create the pair?
```

## Does NOT apply to

- `components/` directories (each app owns its UI independently)
- Test files
- Config files
- Files that are intentionally single-platform (document with a comment)

## Reference

`agent-os/standards/global/cross-platform-development.md`
