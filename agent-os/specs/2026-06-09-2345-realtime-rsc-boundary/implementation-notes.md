# Implementation Notes: realtime-rsc-boundary

Executed 2026-06-10/11 in worktree `trees/realtime-rsc-boundary` (branch from `dev` @ `6efe8891`).

## Smoke checkpoint results (all PASS, verified live on :3100)

| Phase | Checkpoint | Result |
|---|---|---|
| 2 | Edit name in tab A -> sidebar + header of tab B update without refresh | PASS (both directions: rename + revert). Console clean, no hydration warnings. |
| 3 | app_name change -> marketing navbar/footer in ANON tab updates in ~1-2s | PASS (Pareto -> ParetoLive -> Pareto, all live; covers 6A: anon push via 20260609120000 policy). |
| 4 | Admin edits terms -> /legal/terms in anon browser context updates without refresh; fresh anon load also fresh | PASS after the updateTag fix (see below). Anon channel join + broadcast delivery also verified standalone (node script + in-page raw WS probe). |
| 6B | user_files dropped from supabase_realtime publication (user-approved 2026-06-11) | Done; post-squash guard asserts 5 named realtime.messages policies and stays green. |
| 6C | Mobile parity | Verified by code: `useProfile()` consumed in `apps/mobile/src/app/(app)/index.tsx`, `account.tsx`, `admin/_layout.tsx`, `components/dashboard/welcome-card.tsx`; the hook itself carries `useRealtimeProfile`, so mobile surfaces are Live Query by construction. No mobile code change needed. |

## Critical finding (not in the original plan)

**Next 16 `revalidateTag(tag, profile)` is stale-while-revalidate.** The live push for legal
pages silently no-opd: the listener received the broadcast and ran the debounced
`router.refresh()`, but that FIRST post-invalidation request was served the OLD
`unstable_cache` entry (SWR) and no later refresh followed. Diagnosed with in-page WS frame
probes + `serverHtml FRESH / dom STALE` differential. Fix: `updateTag(tag)` (hard expire,
read-your-writes) in `upsert-legal-page.ts` AND `app-settings.ts` (same defect there, masked
by the admin tab's own `router.refresh()` consuming the stale hit first). Codified in
ADR-0131 + `supabase/realtime-by-default` §"RSC boundary".

## Deviations from plan

- `(account)/layout.tsx` also seeded + dropped static props (plan only named the `(app)` layout; SiteHeader's interface change forced both call sites).
- `/create-agentos-standard` and `/record-decision` skills are archived (ecosystem reset 2026-06-09): standard edit and ADR-0131 were authored manually following existing file conventions.
- `sync-foundations-axis.sh` ran: 0 mirrors synced (all 14 skill dirs archived; no drift surface remains).
- Test-data cleanup: profile name, app_name, and terms content all reverted (markers stripped via SQL after the e2e passes).
