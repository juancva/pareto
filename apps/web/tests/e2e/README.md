# E2E suite

Gated tests that talk to a real local Supabase + a running Next.js dev server.
Default `pnpm test` and `pnpm test:critical` skip this directory; the gate is
`process.env.E2E === "1"`.

## Run

```bash
# 1. Start the local stack (each in its own terminal, or backgrounded):
pnpm supabase:start
pnpm --filter @pareto/web dev

# 2. Verify agent-browser is on PATH (v0.22+):
which agent-browser
agent-browser --version

# 3. Run the suite:
E2E=1 pnpm --filter @pareto/web test:e2e
```

## What runs here

| File                          | What it covers                                                                                                    | Spec                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `auth/oauth-callback.spec.ts` | Three cases on `apps/web/app/(auth)/callback/route.ts`: missing code, invalid code, post-callback dashboard state | `docs/qa/2026-05-19-oauth-callback-e2e-spec.md` |

## Conventions

- One `*.spec.ts` per route/feature.
- Fixtures live next to the suite (`auth/fixtures/`) and are gitignored except
  for the helper code itself.
- Helpers wrap the `agent-browser` CLI (`auth/helpers/`).
- Each suite is gated at module load via `describe.skipIf(!process.env.E2E)`,
  not via folder-level config; that keeps the gate visible in the test file.

## Cleanup

Per `docs/qa/2026-05-19-oauth-callback-e2e-spec.md`, each run creates users
with a `RUN_ID` suffix and cleans them up in `afterEach` via the admin API.
For a full reset between campaigns, run `pnpm supabase:reset`.

## Why a separate `test:e2e` script

Default unit tests must stay fast and dependency-free. E2E needs Supabase +
dev server + agent-browser running. Mixing the two would force every PR run
to either provision the stack or skip silently; an explicit script keeps
intent visible.

## Why `test:e2e` runs ONE spec file per process

The script loops `vitest run <file>` per spec instead of `vitest run tests/e2e/`.
All specs share a single agent-browser daemon (one Chrome). `fileParallelism:
false` (in `vitest.config.ts`, gated on `E2E=1`) stops two specs running at once,
but specs still contend across files within one process: a prior spec's `close()`
leaves the daemon in a state where the next spec's first command hangs. Running
each spec in its own process (with the `global-setup.ts` daemon warmup per run)
isolates them and was the only reliably-green configuration. Do NOT "simplify"
this back to `vitest run tests/e2e/`; it reintroduces cross-file daemon flakiness.
