# E2E suite

Gated tests that talk to a real local Supabase + a running Next.js dev server.
Default `pnpm test` skips this directory; the gate is
`process.env.E2E === "1"`.

## Run

```bash
# 1. Start the local stack in its own terminal, on the ports of supabase/config.toml:
pnpm dev:start

# 2. Verify agent-browser is on PATH, in the version CI pins (AGENT_BROWSER in web-ci.yml):
agent-browser --version

# 3. Run the suite:
E2E=1 pnpm --filter @repo/web test:e2e
```

## Conventions

- One `*.spec.ts` per route/feature.
- Fixtures live next to the suite (`auth/fixtures/`) and are gitignored except
  for the helper code itself.
- Helpers wrap the `agent-browser` CLI (`auth/helpers/`).
- Each suite is gated at module load via `describe.skipIf(!process.env.E2E)`,
  not via folder-level config; that keeps the gate visible in the test file.

## Cleanup

Each run creates users
with a `RUN_ID` suffix and cleans them up in `afterEach` via the admin API.
For a full reset between campaigns, run `pnpm supabase:reset`.

## Why a separate `test:e2e` script

Default unit tests must stay fast and dependency-free. E2E needs Supabase +
dev server + agent-browser running. Mixing the two would force every PR run
to either provision the stack or skip silently; an explicit script keeps
intent visible.

## Browser isolation

Each spec needs its own process and agent-browser session. Sharing the daemon let one
file's cleanup hang the next file. Vitest runs up to two isolated forks locally and three in CI.
Use a unique recipient and read only its messages. Clearing Mailpit would delete
mail that the other spec is waiting for.
