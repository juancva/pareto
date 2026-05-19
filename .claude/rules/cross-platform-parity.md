---
description: "Web-First Parity Flow: shared layer (hooks, validators, utils, types) lives in packages/; UI per surface. Flags new code in apps/{web,mobile}/ that should be in packages/."
paths:
  - "apps/web/**"
  - "apps/mobile/**"
  - "packages/**"
standards:
  - global/cross-platform-development
  - global/entity-hook-ssot
---

# Cross-Platform Parity (Edit-Time Enforcement)

**Policy:** Mobile features that already exist (or have equivalents) on web MUST consume the shared layer in `packages/` instead of re-implementing in `apps/mobile/`. Same applies in reverse for web.

Standard (SSoT): `agent-os/standards/global/cross-platform-development.md` (Web-First Parity Flow section)

## Trigger

Flag when editing a `.ts` or `.tsx` file under `apps/mobile/**` (or `apps/web/**`) and the change introduces:

1. A new hook function named `use*` that fetches/mutates a domain entity, AND there is no equivalent file in `packages/hooks/src/`
2. A new Zod schema or validator, AND there is no equivalent file in `packages/validators/src/`
3. A new pure utility function (no platform-specific imports like `next/*`, `expo-*`, `react-native`), AND there is no equivalent in `packages/utils/src/`
4. A new TypeScript type or DTO for a domain entity, AND `packages/types/src/` already exports a related type

## Detection helpers

```bash
# Did the diff add a use* hook in apps/?
git diff --diff-filter=A -- 'apps/*/hooks/use*.ts*' 'apps/*/src/hooks/use*.ts*' 'apps/*/src/lib/use*.ts*'

# Does packages/hooks already export a related symbol?
grep -rn "export.*use<EntityName>" packages/hooks/src/

# Did the diff add a Zod schema in apps/ instead of packages/validators/?
git diff --diff-filter=A -- 'apps/*/lib/validators/*' 'apps/*/src/lib/validators/*'
```

## Flag format

Severity `should-fix` for new code in apps/* that should have been in packages/*:

```
[cross-platform-parity: should-fix] {file}:{line} adds {symbol} in apps/{web|mobile}/ but the cross-platform contract puts this in packages/{hooks|validators|utils|types}/.

Fix path:
1. Create the symbol in packages/{layer}/src/
2. Re-export from the corresponding apps/{platform}/ file (or import directly via @pareto/{layer})
3. Both web and mobile consume from the same source

Allowed exceptions (require comment):
// cross-platform-parity: platform-specific — {reason} — authorized by {name} on {YYYY-MM-DD}

Valid reasons: web uses Server Action (Next.js only), mobile uses native module (expo-secure-store, react-native-purchases), platform-specific UX (web modal vs mobile sheet wrapper).
```

Severity `critical` when the change creates a fork of an EXISTING packages/ symbol:

```
[cross-platform-parity: critical] {file} re-defines {symbol} which already exists in packages/{layer}/. This will silently diverge.

Stop. Delete the local copy and import from @pareto/{layer}.
```

## Do NOT flag

- The file IS a `packages/` file (you are creating the canonical version)
- A test file (`*.test.*`, `*.spec.*`, `__tests__/**`)
- A platform-specific wrapper around a shared core (e.g., `apps/mobile/src/components/AvatarUpload.tsx` that internally calls `expo-image-picker` and then `packages/utils/uploadAvatar.ts`)
- The diff explicitly moves code FROM apps/ TO packages/ (the trigger should fire on the OLD location, not the new packages file)
- An authorized-skip comment is present: `// cross-platform-parity: platform-specific — {reason}`

## Why this rule exists

Mobile Parity Week (2026-05-16) shipped Phase 1-3 of porting web auth flows to mobile. The flow was: read web implementation, then write mobile equivalent. Without an edit-time guard, a tired engineer (or AI) will inevitably re-create a hook in `apps/mobile/src/hooks/useFoo.ts` when `packages/hooks/src/use-foo.ts` already exists, locking in drift that costs hours to undo. This rule fires at write time, before the duplicate ships.

## Output behavior

- Non-blocking for `should-fix`, blocking for `critical`
- Bundle at end of response with other improvements
- One flag per added file (not per line)
- Never auto-fix without explicit user approval (moving files between packages and apps has side effects on build config, package.json deps, and import graph)
