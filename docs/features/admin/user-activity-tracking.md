---
TITLE: User Activity Tracking
AI_CONTEXT: Load when working on user presence, last-active/last-login UI, the admin users table, write-amplification concerns in Postgres, or extending activity capture (per-action tracking, online-now indicators). Explains why three coordinated layers exist and what each one captures.
DEPENDENCIES:
  - ../../database/supabase-foundation.md
  - ../../architecture/technical-inventory/db-functions.md
  - ../../architecture/technical-inventory/components.md
TECH: [supabase, nextjs, react]
---

# User Activity Tracking

Surfaces two signals in the admin users table:

1. **Last login** (discrete event) -- when the user last completed an authentication flow. Sourced from `auth.users.last_sign_in_at`, the column Supabase updates natively on every login.
2. **Last active** (continuous presence) -- when the user was last interacting with the app. Sourced from `public.user_activity.last_active_at`, a column this feature maintains.

The dot indicator (`bg-success` 8px circle next to the relative time) appears only on Last active when the timestamp is within the last 2 minutes. Last login never shows the dot because login is a discrete event, not a presence signal.

## Why three layers (and not just one)

A naive "UPDATE users SET last_active_at = now() on every request" implementation has two failure modes:

- **Postgres write amplification.** Each UPDATE creates a new row version (MVCC) and rewrites every secondary index. On `profiles` (which has trigram GIN indexes for search), this multiplies the cost ~5x per update. Caching, autovacuum, and replication all degrade.
- **Coverage gaps.** A user can stay on a single page for 30 minutes refreshing data via React Query without ever triggering a Next.js middleware request. Server-side instrumentation alone misses this.

The three layers each solve one piece:

```
┌──────────────────────────────┐
│  User in the app             │
│  (navigates, filters, edits) │
└──────────────┬───────────────┘
               │
       ┌───────┴────────────────────────┐
       │                                │
       ▼                                ▼
┌───────────────────────────┐  ┌───────────────────────────┐
│  proxy.ts middleware      │  │  ActivityHeartbeat        │
│  (server, every nav)      │  │  (client, every 60s)      │
│  Captures: page nav,      │  │  Captures: dwell time,    │
│  Server Action calls      │  │  React Query, modals      │
└───────────┬───────────────┘  └─────────────┬─────────────┘
            │                                │
            └────────────────┬───────────────┘
                             ▼
              ┌────────────────────────────────┐
              │  touch_user_activity() RPC     │
              │  ON CONFLICT WHERE             │
              │    last_active_at < now() - 1m │
              │  (SQL-level throttle)          │
              └────────────────┬───────────────┘
                               ▼
              ┌────────────────────────────────┐
              │  public.user_activity table    │
              │  fillfactor 80, no 2nd index   │
              │  (HOT-update friendly)         │
              └────────────────────────────────┘
```

| Layer | Where | Captures | Misses |
|---|---|---|---|
| `proxy.ts` middleware | Server, every Next.js request | Page navigations, Server Action calls, public-route bypass | Direct Supabase RPC calls from client, WebSocket events |
| `ActivityHeartbeat` | Client, 60s timer while visible | Single-page dwell, React Query refetches, modal interactions, pure client clicks | Background tabs (intentional: not active), closed browser |
| `touch_user_activity` throttle | SQL `ON CONFLICT WHERE` | Caps actual writes to 1 per minute per user regardless of caller frequency | Nothing: this is the safety net |
| `user_activity` table design | `fillfactor 80`, no secondary index | Each UPDATE is a Heap-Only Tuple (HOT): in-place, no index rewrite | Cannot sort or filter by `last_active_at` (would need an index, breaks HOT) |

## Components

### Table: `public.user_activity`

```sql
CREATE TABLE public.user_activity (
  user_id        uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_active_at timestamptz NOT NULL DEFAULT now()
) WITH (fillfactor = 80);
```

- **`fillfactor = 80`** reserves 20% page space per row so updates fit in the same page (HOT update). Without it, an UPDATE moves the row to a new page and rewrites every index.
- **No secondary indexes.** HOT only applies when no indexed column changes. Since we update `last_active_at` constantly, indexing it would defeat the design.
- **RLS: admin-only read.** Regular reads happen via `get_admin_users()` (SECURITY DEFINER, bypasses RLS). The policy exists as defense in depth.

### RPC: `public.touch_user_activity()`

```sql
INSERT INTO public.user_activity (user_id, last_active_at)
VALUES (auth.uid(), now())
ON CONFLICT (user_id) DO UPDATE
  SET last_active_at = EXCLUDED.last_active_at
  WHERE public.user_activity.last_active_at < now() - interval '1 minute';
```

- **SECURITY DEFINER** so it can INSERT into a table whose RLS allows only admin SELECT.
- **No-op if `auth.uid()` is null** (defensive: avoids inserting NULL rows if a caller is misconfigured).
- **`WHERE` on the ON CONFLICT UPDATE** is the throttle. If the row was written within the last 60 seconds, the UPDATE is skipped entirely (no row version created, no autovacuum impact). This is the key reason callers can fire freely.

### Middleware: `apps/web/lib/supabase/proxy.ts`

After session validation, the middleware fires `supabase.rpc("touch_user_activity")` fire-and-forget if all of:

- `user` exists (authenticated)
- Route is not in `PUBLIC_ROUTES` (no anon contamination)
- Route is not under `/api/*` (avoid latency on webhook responses; API routes self-authenticate)

Errors are logged via `console.warn` and never bubble up: an activity ping failure must not break navigation.

### Component: `apps/web/components/activity-heartbeat.tsx`

Mounted under the `(app)` layout (alongside `ThemeSync`). On mount:

1. Immediate ping (covers users who land directly via SSR cache without middleware re-run).
2. `setInterval(ping, 60_000)` while `document.visibilityState === "visible"`.
3. `visibilitychange` listener: pause when hidden, ping immediately on return.
4. Cleanup on unmount: clear interval, remove listener.

Background tabs are intentionally skipped so a user with 10 tabs open doesn't inflate the "active now" signal.

### Display: `apps/web/app/(app)/admin/users/columns.tsx`

- Both columns use `renderTimestampCell(iso, options?)` for consistent relative-time + tooltip rendering.
- Only the **Last active** column passes `{ activeNow: true }`, which conditionally prepends the green dot when `Date.now() - iso < 2 minutes`.
- 2 minutes = 60s heartbeat interval + 60s grace buffer to avoid flicker if a ping is delayed by network jitter or visibility transitions.
- Both columns are `enableSorting: false` (sort would require an index incompatible with HOT updates).

## Tuning parameters

The three time constants must move together. Changing one in isolation creates visible bugs.

| Constant | Current | Where | Effect of increasing | Effect of decreasing |
|---|---|---|---|---|
| SQL throttle | 1 minute | `touch_user_activity` `ON CONFLICT WHERE` | Fewer writes, staler `last_active_at` | More writes (linear with traffic), fresher data |
| Client heartbeat | 60 seconds | `INTERVAL_MS` in `activity-heartbeat.tsx` | Less precise presence | More RPC calls (still no-op at SQL level) |
| Dot threshold | 2 minutes | `isActiveNow()` in `columns.tsx` | Dot stays on longer after user leaves | Dot may flicker if heartbeat is delayed |

**Rule of thumb:** `dot threshold >= heartbeat interval + grace`, and `heartbeat interval >= SQL throttle`. Breaking the second rule wastes RPC calls (they all no-op); breaking the first causes the dot to flicker while the user is actively present.

## What this feature does NOT do

- **Online/offline tracking.** Supabase Realtime Presence is the right tool for that, but adds WebSocket overhead, presence-state management, and reconnect handling. We chose persistent timestamp + threshold-based "active now" badge instead because the admin portal does not need second-level granularity.
- **Login history.** `auth.users.last_sign_in_at` is a single timestamp, not a log. Per-login audit (with IP, user agent, device) would live in `audit_logs` or a dedicated `login_history` table. Not in scope.
- **Sort by activity.** Would require a btree index on `last_active_at`, breaking the HOT-update guarantee. If needed, the migration path is a partial index over the last 30 days only, accepting the 5x write cost.
- **Per-user `last_active` view in `/portal/account`.** The infrastructure exists. The UI is intentionally not added: nudges feature creep before any signal it's wanted.

## Failure modes and how they look

| Failure | Symptom | Where to look |
|---|---|---|
| Heartbeat blocked by ad-blocker or noscript | Last active drifts ~5 min behind real activity, only updates on route nav (middleware still works) | Browser console for the warn line `[activity-heartbeat] ping failed` |
| RPC SECURITY DEFINER misconfigured | `auth.users.last_sign_in_at` shows fine, `last_active_at` is always `—` | `psql`: `SELECT prosecdef FROM pg_proc WHERE proname='touch_user_activity'` should be `t` |
| Throttle window misaligned with heartbeat | Dot flickers on/off while user navigates | Verify `dot_threshold >= heartbeat_interval + grace` |
| `fillfactor` missing (table was recreated without it) | Database write latency rises, `pg_stat_user_tables.n_tup_hot_upd` near 0 | `psql`: `SELECT reloptions FROM pg_class WHERE relname='user_activity'` |

## Related

- `.claude/skills/project-standards/reference/database.md` (HOT updates and write amplification)
- `docs/database/supabase-foundation.md` (table schema + RPC catalog)
- `docs/architecture/technical-inventory/db-functions.md` (`touch_user_activity` + `get_admin_users` entries)
- `docs/architecture/technical-inventory/components.md` (`ActivityHeartbeat` entry)
