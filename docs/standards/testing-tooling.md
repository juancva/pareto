# Testing tooling

## Suites

Do not add Playwright, pgTAP or MSW. An async Server Component cannot render in jsdom: cover it with an E2E spec.

```bash
SUPABASE_INTEGRATION=1 pnpm turbo test:integration --filter=@repo/web
```

Without that flag, on your machine, every integration test is skipped and the run passes. Run E2E before the integration suite, which publishes new terms: for five minutes the sign-up page keeps the old ones, and then asks to accept them again.

CI skips most of `dev-toolbar.spec.ts`, which needs `pnpm dev:start`: run it by hand when you touch the Dev Toolbar.

## What earns a test

- A test names a break: a line of the product whose removal turns it red and leaves the others green. Break that line once and see it.
- Before you delete or merge a test, break what it guarded and see another one go red.

## What gates what

E2E does not run on a pull request to `dev`: run it on your machine when you touch a flow it covers.

Merge `main` into `dev`, wait for green there, and then open the PR to `main`, which reuses that result. After you change a runner, secret or image, run the last Web CI of `dev` again. After you change the base of a PR to `main`, close and reopen it, or its checks never start.

- GitHub bills each job of a private repo rounded up to a minute: put a new check in the job that ends first.
- Migrations and seed always run from zero: do not cache a database.
- Runners of your own must be new for each job, with no access to a private network, because a pull request runs its code there.
- Dependabot does not see the Edge Functions: once a month run `deno audit` in `supabase/functions`, raise the `npm:` versions by hand with `deno.lock`, and run `pnpm test:functions`.
- A test that passes only on retry is a failure. Find the cause; do not add `retry`. A flaky test you cannot fix gets `test.skip` and an issue.
- A gated suite uses `requireSuiteEnv()` with `describe.skipIf`. It throws in CI when the flag is missing, so a badly configured job fails instead of passing with nothing run.

## Speed

- Measure speed on a production build (`next build`, `next start`) with the CPU slowed 10 times, never on `pnpm dev:start`. A press gets its answer in 200 ms. Raise a `LIMIT_KB` only with the reason in the commit.
- No fixed wait in the app or in a test: wait for the condition.
- **Tests.** A unit file that takes more than 5 seconds gets a cheaper way to prove the same: call the function and not the script, share one setup, or join tests that repeat it. Find the slowest with `pnpm --filter @repo/web exec vitest run tests/unit --reporter=json`.

## Lint

A comment survives only when all three are true: a competent agent would otherwise make a harmful edit; the cause is outside our code; and no name, type, test or error message can carry it. The owner approves it in `approvedComments`, or in `approvedSqlComments` for SQL. In shell, CSS, YAML and TOML only review enforces this.

## RLS and RPC tests

Assert through a signed-in user. `service_role` is only for setup and cleanup.

- An UPDATE or DELETE that row security filters returns no error, only 0 rows: read the row with the admin client after it.

## Test data

- Create new users in each test and delete them after it.
- Test addresses end in `@example.test`, never `@test.com`, which is a real domain. An address that receives real mail never goes in committed code.
- For a signed-in person use `createSignedInPerson`; use `auth.signUp` only when the sign-up is what you test.

## E2E

- Never clear Mailpit: the other spec may be waiting for its mail. Use an address of your own.
- `auth.admin.generateLink` sends nothing, so it proves nothing about an email.

## How to prove a screen is live

CI proves the path. Walk by hand when the change is visible or touches the connection.

Leave the screen of session A open, untouched and in front: a save, a click, a tab switch and the timed refetch also read again. The change of B must show within 5 seconds, twice in a row.

Session B makes the change through the app's own save. A direct write to the database leaves the old server cache of the public settings and legal pages.
