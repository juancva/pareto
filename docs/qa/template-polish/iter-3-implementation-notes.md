# Implementation Notes: polish-template iter-3 (auth)

Plan: ~/.claude/plans/iridescent-crunching-waterfall.md
Started: 2026-05-31

## Design decisions

### 11:20 - getClientIp home: lib/security/ not lib/auth/
Plan suggested `lib/auth/utils.ts`. Moved to `lib/security/client-ip.ts` because
`ai/chat/route.ts` (a non-auth consumer) also uses it; importing an IP helper from
`lib/auth` into a chat route is a layering smell. `lib/security/` already hosts
`rate-limit.ts`, a sibling cross-cutting concern.

### 11:21 - IP validation via node:net isIP, not hand-rolled regex
Chose `node:net` isIP over a custom IPv4/IPv6 regex (the latter is the "weak solution"
trap: IPv6 regex is error-prone). All consumers are Node runtime route handlers/actions
(no `export const runtime = "edge"`). Documented the module as Node-only so it is never
imported from proxy.ts (Edge).

## Deviations

### 11:35 - Consolidated chat's getClientIp despite non-auth scope
Plan marked chat alignment as "optional cleanup". Did it because leaving a second
function named `getClientIp` with a different contract ("unknown" fallback, no validation)
next to the new shared one is a CaC naming-collision smell. Chat keeps its `?? "unknown"`
rate-limit-key fallback at the call site.

## Tradeoffs

### 11:24 - Worktree could not run vitest (tsconfig unresolved)
The worktree lacks a full `pnpm install`, so `vitest` fails to load tsconfig. Verified
getClientIp logic deterministically via a standalone `node -e` script (8/8 cases pass).
The vitest test file ships and runs in CI / main repo. Did not run `pnpm install` in the
worktree (heavy, ~node_modules per worktree) for a verification that the node script
already covers.
