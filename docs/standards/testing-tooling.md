# Testing tooling

What this repo runs and where tests go. Philosophy (what to test, TDD for critical paths, mocking at boundaries) lives in the user skill `standards` (`testing-philosophy.md`). RLS policy design: [supabase-rpc-rls.md](supabase-rpc-rls.md).

---

## Test stack

| Tool                                       | Layer                                                            | Where                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Vitest** + Testing Library               | Unit: functions, hooks, validators, components, Server Actions   | `apps/web/tests/unit/` (jsdom or Node), `packages/*/__tests__/`, `packages/storage/src/*.test.ts` |
| **Vitest** against local Supabase          | Integration: RLS, RPCs, storage, email idempotency               | `apps/web/tests/integration/*.integration.test.ts`                                                |
| **Vitest** driving the `agent-browser` CLI | E2E: auth flows, profile, member kept out of `/admin`, redirects | `apps/web/tests/e2e/*.spec.ts`                                                                    |
| Node scripts and one Vitest suite          | Rehearsals of a cutover, run by hand and by no gate              | `apps/web/tests/operations/`; how to run them: `docs/operations-sop/portable-identity.md`         |
| **Deno test**                              | Edge Functions                                                   | next to the source in `supabase/functions/`                                                       |

There is no Playwright, no pgTAP, no MSW and no visual regression suite. Mock the network with `vi.fn()` / `vi.mock()`. Async Server Components cannot render in jsdom: cover them with an E2E spec.

---

## Test scripts

```bash
pnpm test              # unit tests of every workspace (what CI runs)
pnpm test:functions    # Edge Functions (Deno), with their types

# need a local Supabase (and, for E2E, a running app)
SUPABASE_INTEGRATION=1 pnpm turbo test:integration --filter=@repo/web
E2E=1 pnpm turbo test:e2e --filter=@repo/web        # how to run it: apps/web/tests/e2e/README.md
```

---

## CI gate mapping

Everything below lives in `.github/workflows/web-ci.yml`, except the first three rows and the last two.

| Gate              | Trigger                                            | Must pass                                                                                                                                                          | Blocks                                                                                                       |
| ----------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Agent edit        | Claude Code edits a TS/JS file                     | Oxlint on that file (`.claude/hooks/lint-edited-file.sh`)                                                                                                          | Nothing; returns the errors to the agent                                                                     |
| Owner's answer    | Claude Code edits a read exception                 | The owner allows it. The shell cannot write `exceptions.ts` nor `authorization-callers.ts` (`.claude/hooks/ask-owner-for-exceptions.mjs`)                          | The edit. It does not stop a person, another tool or an unusual script                                       |
| Pre-commit        | `git commit`                                       | Oxlint + Prettier on staged files                                                                                                                                  | Local commit                                                                                                 |
| `ci` job          | PR to `dev` or `main`, push to `dev`, by hand      | Scope check, lint, migration markers (below), import rules (`pnpm depcruise:check`), unused code (`pnpm knip`), types, unit tests, Edge Function tests, build      | Merge to `dev`                                                                                               |
| `integration` job | same                                               | Generated types and the read map match the migrations, the Supabase advisors, the integration suite, then the permissions check, on a local Supabase in the runner | Merge to `dev`                                                                                               |
| `e2e` job         | PR to `main`, push to `dev`, by hand               | E2E suite                                                                                                                                                          | Merge to `main`. It does not run on a PR to `dev`, so run it on your machine when you touch a flow it covers |
| `security.yml`    | Change in the lockfile or `.github/`, every Monday | `pnpm audit`, and zizmor on the workflows: an action that is not pinned to a commit fails                                                                          | Nothing by itself; fix it before you merge                                                                   |
| CodeQL            | PR to `main`, every week                           | No new alert                                                                                                                                                       | Nothing by itself; it is on in the repository settings, not in a file                                        |

`scripts/protect-main.sh` makes the three Web CI jobs required on `main` and turns CodeQL on. If you rename a job, change that script and run it again. Why these tools and this runner: ADR-0152.

Rules:

- **A test that passes only on retry is a failure.** No suite retries. Find the cause; do not add `retry`.
- A flaky test you cannot fix gets `test.skip` plus an issue. Delete it if it stays skipped for two weeks.
- The suites gate on env vars with `describe.skipIf`. `requireSuiteEnv()` throws in CI when the flag is missing, so a misconfigured job fails instead of reporting green with nothing run. Use it in every new gated suite.
- The CI `e2e` job runs `next start`, which means `NODE_ENV=production`. Server variables are read when the server starts, so set them on the "Start web server" step, not on the build or test step. Email settings are different: the functions send every email, so they go in the `supabase/functions/.env` that the job writes.
- No coverage threshold is enforced.

---

## Lint and size limits

One config for the whole repo: `oxlint.config.mts` at the root covers `apps/`, `packages/`, `supabase/functions/` and `scripts/`. Every finding fails it. Limits: file 800 code lines, function 80, cyclomatic complexity 15, nesting 4, parameters 4. Test files skip the function limit; `components/ui/` (third-party) skips all of them. Reasoning and how to split: `standards` → `code-quality.md` § Size and complexity limits.

**JS plugins are alpha in Oxlint** (ADR-0150). `no-restricted-syntax` comes from `oxlint-plugin-eslint`, `next-js/no-location-assign-relative-destination` from `@next/eslint-plugin-next`, and the rules of this repo, `local/no-comments` and `local/live-reads`, from `scripts/oxlint/`. The `oxlint*` packages have exact versions: upgrade them together, and `apps/web/tests/unit/lint/` must pass, because it plants the mistakes those rules catch.

**Types.** In `apps/` and `packages/` lint reads the types: no cast that narrows (`no-unsafe-type-assertion`), no `!`, and no `switch` over a union with a missing case, even when it has a `default`. Tests may cast and use `!`. Edge Functions import from `npm:`, which lint cannot resolve, so there every `as` except `as const` is an error. Instead of a cast: `parseReply` for an RPC that returns `Json` ([data-fetching.md](data-fetching.md)), `isRecord()` in an Edge Function, `.find()` for a value of a known list.

**Reads that feed a screen.** `local/live-reads` covers every app and package. It rejects `.rpc()`, `.from()` on a table, the REST address of the database and the query functions of TanStack Query, unless the query call takes what a function named `*QueryOptions` returns, unchanged ([data-fetching.md](data-fetching.md)). A write is accepted only in the `mutationFn` of a mutation, a Server Action or a Route Handler. It takes the reads and the writes from the read map, and the other callers from the list that the owner approves. Tests are exempt. Web CI runs for a change in any app or package, but the integration and E2E jobs test only `apps/web`: a second app adds its own.

**No comments.** The local rule `local/no-comments` (in `scripts/oxlint/no-comments.mjs`) rejects every comment except complete tool directives. In `components/ui/` it checks only the disables. What it accepts:

- `oxlint-disable*` that names its rules and ends in ` -- reason`. A disable that no longer hides anything is an error, and `local/no-comments` and `local/live-reads` cannot be disabled inline. `eslint-disable*` does nothing and counts as a comment.
- `@ts-expect-error`, `@vitest-environment`, `deno-lint-ignore`, `prettier-ignore` and the other directives listed in the rule.
- `/** @type {...} */` and its relatives, in JS files only.

Put the reason in a name, a type or a test that fails when the handling is removed. A comment survives only when all three are true: a competent agent would otherwise make a harmful edit; the cause is outside our code (vendor, platform, protocol); and no name, type, test, lint rule or error message can carry it. It is one short sentence with no prefix, and the owner approves it as a count for that file in `approvedComments` (`oxlint.config.mts`). The count must match: lint also fails when a file has fewer comments than approved. The same test applies to SQL, shell, CSS, YAML and TOML, where only review enforces it.

**One SQL comment is required.** A migration that defines a function or view that already exists starts from its newest definition and names it on its own line: `-- replaces <name> from <migration file>`. `scripts/check-migration-markers.mjs` fails in CI without it, and when a migration is dated in the future, because an older definition would run after a newer one. Migrations up to `20261222060000` are exempt from the comment.

---

## RLS and RPC tests

Assert through a signed-in user, never through `service_role`. Exemplar: `apps/web/tests/integration/rls/multi-user-rls.integration.test.ts`.

```ts
const admin = createClient(url, SERVICE_ROLE_KEY); // setup and teardown ONLY
const user = createClient(url, PUBLISHABLE_KEY); // every assertion

const { data } = await user.from("profiles").select();
expect(data).toHaveLength(1); // only their own row
```

- INSERT blocked by RLS returns error `42501`.
- UPDATE and DELETE blocked by RLS do **not** return an error: HTTP 200 and 0 rows. Check the row afterwards with the admin client.
- Every INSERT policy with a business condition has a paired UPDATE test. Missing parity is privilege escalation.
- `callable-functions.integration.test.ts` holds one row per function that `anon` or `authenticated` may execute, with the personas allowed to use it, and calls each function as every persona. A new callable function without a row fails. Add the row only when the grant is intended, never to make a change pass.
- `tables-have-rls.integration.test.ts` fails when a `public` table has row level security off.

---

## Test data

- Create fresh users per test with a `RUN_ID` in the email and delete them in `afterEach` / `afterAll`.
- A test that only needs a signed-in person uses `createSignedInPerson` (`apps/web/tests/utils/test-person.ts`): the account gets a stored low-cost hash, so it costs a third of a real sign-up. Use `auth.signUp` when the sign-up or the password is what you test.
- The integration suite runs `analyze` once before the first file (`apps/web/tests/integration/global-setup.ts`). A database that just started has no statistics, and the planner then makes the viewer test miss its 20-second limit and the invitation tests take twice as long.
- Never test against production data.
- **Always `@example.com`** (reserved by RFC 2606, never bounces). **Never `@test.com`:** it is a real domain, and hard bounces damage the sender reputation. Accounts that must receive real mail never appear in committed code.

| Type                          | Pattern                         | Where                                          |
| ----------------------------- | ------------------------------- | ---------------------------------------------- |
| Seed                          | `persona@example.com`           | `supabase/seed.sql`                            |
| Realistic, receives real mail | `{base}+{tag}@{working_domain}` | `.claude/test-identity.local.yml` (gitignored) |
| Ephemeral                     | `<suite>-${RUN_ID}@example.com` | Test code only                                 |

Seed personas, their password and their roles: [local setup](../operations-sop/local-setup.md#test-users). Names are realistic, with no "Test" in them.

Local mail: Mailpit at `http://127.0.0.1:54324` captures all auth and welcome mail while the email mode is `mailpit` (`pnpm email:status`). The E2E suite refuses to run in `resend` mode.

A test of an email flow reads the real email through Mailpit's API and follows its link or types its code. It polls for the message instead of waiting a fixed time, and uses its own address. `auth.admin.generateLink` is not a substitute: it sends nothing, so it proves nothing about the email. The sign-up confirmation and first password tests run only with `E2E_CONFIRMATIONS=1`, because confirmation is off by default, and the email change test checks that both addresses must confirm only with it; Web CI turns confirmation on and runs them last. Delivery through the real provider is not covered: check it by hand after you set up a domain.

---

## How to prove a screen is live

A new or changed screen needs these, cheapest first:

| Level                                          | What it proves                                                   | When it runs                                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Typecheck and lint                             | The screen reads through an approved path                        | While you write, and every PR                                                                        |
| Viewer test (`viewers.integration.test.ts`)    | Its tables announce to the right people and to nobody else       | Every PR. A new read or table adds its cases ([supabase-rpc-rls.md](supabase-rpc-rls.md), section 6) |
| Faked connection (`packages/hooks/__tests__/`) | Lost notices, reconnection, closed channels                      | Every PR. It grows only when the connection changes                                                  |
| Two real browsers (`live-name.spec.ts`)        | The whole path works, from one person's save to another's screen | Every push to `dev`. One path for the whole app, not one per screen                                  |
| Walk by hand                                   | It updates in front of a person, without flicker                 | Only when the change is visible or touches the connection                                            |

Do the walk in this order, because a save, a click, a tab switch and the timed refetch also read again:

1. Session A opens the screen, waits until it settles, and leaves it untouched and in front.
2. Session B, a separate one, makes the change through the app's own save. A direct write to the database leaves the old server cache of the public settings and legal pages.
3. The screen of A shows it within 5 seconds, twice in a row, so that a timer does not pass by luck.

---

## Browser checks by hand

Use `agent-browser` for evidence and quick checks, not as a substitute for a test. Order matters: `open`, `wait --load networkidle`, then `snapshot -i`. A snapshot taken before hydration returns stale refs, and refs expire after any navigation or DOM change.
