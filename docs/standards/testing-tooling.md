# Testing tooling

## Suites

| Tool                                   | What it tests                                            | Where                                                                    |
| -------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------ |
| Vitest and Testing Library             | Functions, hooks, validators, components, Server Actions | `apps/web/tests/unit/`, `packages/*/__tests__/`, `packages/storage/src/` |
| Vitest against local Supabase          | Row security, RPCs, storage                              | `apps/web/tests/integration/*/*.integration.test.ts`                     |
| Vitest driving the `agent-browser` CLI | Whole flows in a browser                                 | `apps/web/tests/e2e/`                                                    |
| Deno test                              | Edge Functions                                           | Next to the source in `supabase/functions/`                              |

There is no Playwright, pgTAP, MSW or visual regression suite. Mock the network with `vi.fn()` or `vi.mock()`. An async Server Component cannot render in jsdom: cover it with an E2E spec.

```bash
pnpm test              # unit tests of every workspace
pnpm test:functions    # Edge Functions, with their types

# with pnpm dev:start running
SUPABASE_INTEGRATION=1 pnpm turbo test:integration --filter=@repo/web
E2E=1 pnpm turbo test:e2e --filter=@repo/web
```

E2E also needs `agent-browser` on the PATH, in the version that `AGENT_BROWSER` names in `web-ci.yml`, and the email mode `mailpit` (`pnpm email:status`).

## What gates what

| Gate                        | When                                           | What it runs                                                                                                                                                                                                         |
| --------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent edit                  | Claude Code edits a TS or JS file              | Oxlint on that file; it returns the errors and blocks nothing                                                                                                                                                        |
| Owner's answer              | Claude Code edits a read exception, prompts on | The owner allows it, or the edit does not happen (`.claude/hooks/ask-owner-for-exceptions.mjs`)                                                                                                                      |
| Pre-commit                  | `git commit`                                   | Oxlint and Prettier on staged files                                                                                                                                                                                  |
| `ci` result of `web-ci.yml` | PR to `dev` or `main`, push to `dev`           | zizmor, lint, migration markers, import rules, unused code, types, unit tests, Edge Function tests, build                                                                                                            |
| `integration` result        | Same                                           | Generated types and read map match the migrations, Supabase advisors, integration suite                                                                                                                              |
| `e2e` result                | PR to `main`, push to `dev`                    | E2E suite. It does not run on a PR to `dev`: run it on your machine when you touch a flow it covers                                                                                                                  |
| `security.yml`              | The lockfile or `.github/` change, Mondays     | `pnpm audit` and zizmor. An action that is not pinned to a commit fails, because whoever controls a tag can move it. It blocks nothing; the zizmor step in the `ci` job does, without the advisories it reads online |
| CodeQL                      | PR to `main`, every week                       | It is on in the repository settings, not in a file                                                                                                                                                                   |

`ci`, `integration` and `e2e` are the three results that `main` requires. Each one only collects the jobs that do the work, and only on a PR to `main`: a new job goes in the `needs` of one of them, or its failure blocks nothing. They carry another name outside a PR to `main`, because GitHub would accept an older result of the same commit while the new one is not there yet. `scripts/protect-main.sh` makes the three required and asks GitHub to turn CodeQL on. Change the rules in that script, because running it replaces what someone changed on GitHub.

A PR to `main` runs nothing again when, in the last 72 hours, a push to `dev` with exactly the same files passed on its first attempt and none failed. It cannot see a new runner, secret or image: after such a change, run the last Web CI of `dev` again, because a second attempt is never reused. So merge `main` into `dev`, wait for green there, and open the PR then. A push that changes only the docs in `paths-ignore` starts no Web CI, so its PR runs everything. Do not add a file there that a test reads.

- GitHub bills every job of a private repo rounded up to a minute, so measure the wait and the billed minutes of a change together. Put a new check in the job that ends first; add a job or a shard only when the longest job is the one it shortens.
- Vitest gives each runner whole files of about the same total size (`apps/web/tests/utils/shards-of-equal-size.ts`). When one runner takes much longer than the others, split its slowest file.
- The unit tests ask for `--maxWorkers=100%`: Vitest leaves one core free, and a private repo's runner has only two.
- Supabase starts from its slim images with Docker in memory. Migrations and seed always run from zero: do not cache a database.
- To try another runner, such as Blacksmith, set the repository variable `CI_RUNNER`. Blacksmith needs the repo in a GitHub organization. Runners of your own must be new for each job, with no access to a private network, because a pull request runs its code there.
- The version after a pinned action (`# v7.0.1`) is not a comment to clean: zizmor compares it with the commit. Dependabot opens one PR to `dev` each month that moves both. It reads its settings only from `main`.

- A test that passes only on retry is a failure. Find the cause; do not add `retry`. A flaky test you cannot fix gets `test.skip` and an issue.
- A gated suite uses `requireSuiteEnv()` with `describe.skipIf`. It throws in CI when the flag is missing, so a badly configured job fails instead of passing with nothing run.
- The `e2e` job runs `next start`, which means `NODE_ENV=production`. Set server variables on the step that starts the server. Email settings go in the `supabase/functions/.env` that the job writes, because the functions send every email.
- Web CI runs for every change outside `paths-ignore`, but the integration and E2E jobs test only `apps/web`: a second app adds its own.

## Lint

`oxlint.config.mts` covers the whole repo, and every finding fails. Limits: file 800 lines of code, function 80, complexity 15, nesting 4, parameters 4. `components/ui/` is exempt, and test suites skip the function limit.

- **Upgrades.** The `oxlint*` packages have exact versions, because their JS plugins are still alpha. Upgrade them together, and `apps/web/tests/unit/lint/` must pass: it plants the mistakes those rules catch.
- **Types.** No cast that narrows, no `!`, and no `switch` over a union with a missing case, even with a `default`. Tests may cast. In Edge Functions every `as` except `as const` is an error. Use instead `parseReply` for an RPC that returns `Json` ([data-fetching.md](data-fetching.md)), `isRecord()` in an Edge Function, and `.find()` for a value of a known list.
- **Reads that feed a screen.** `local/live-reads` rejects a read of the database that does not go through a function named `*QueryOptions`, and a write outside the `mutationFn` of a mutation, a Server Action or a Route Handler. The owner approves each exception in `packages/hooks/src/reads/`.
- **No comments.** `local/no-comments` accepts only complete tool directives, such as `oxlint-disable-next-line <rule> -- <reason>` and `@ts-expect-error`. An `oxlint-disable` that hides nothing is an error, and the two `local/` rules cannot be disabled inline.

Put a reason in a name, a type or a test that fails when the handling is removed. A comment survives only when all three are true: a competent agent would otherwise make a harmful edit; the cause is outside our code (vendor, platform, protocol); and no name, type, test or error message can carry it. It is one short sentence, and the owner approves it as a count for that file in `approvedComments` (`oxlint.config.mts`). The same test applies to SQL, shell, CSS, YAML and TOML, where only review enforces it.

One SQL comment is required. A migration that redefines a function or view starts from its newest definition and names it on its own line: `-- replaces <name> from <migration file>`. `scripts/check-migration-markers.mjs` fails without it, and also when a migration has a future date, because an older definition would run after a newer one.

Upgrade `typescript` and `dependency-cruiser` together: an old `dependency-cruiser` reads no TypeScript file and passes. The editor needs the extension in `.vscode/extensions.json`, because TypeScript 7 ships no server for the built-in one.

## RLS and RPC tests

Assert through a signed-in user. `service_role` is only for setup and cleanup. Exemplar: `apps/web/tests/integration/rls/multi-user-rls.integration.test.ts`.

- An INSERT that row security blocks returns error `42501`. A blocked UPDATE or DELETE returns no error, only 0 rows: read the row afterwards with the admin client.
- Every INSERT policy with a business condition has a paired UPDATE test. Without that parity a user escalates privileges.
- `callable-functions.integration.test.ts` has one row for each function that `anon` or `authenticated` may execute, with the personas allowed to use it. A new function without a row fails. Add the row only when the grant is intended, never to make a change pass.
- `tables-have-rls.integration.test.ts` fails when a `public` table has row security off.

## Test data

Seed accounts, their password and roles: [local setup](../operations-sop/local-setup.md#test-users).

- Create new users in each test, with a `RUN_ID` in the email, and delete them in `afterEach` or `afterAll`. Never test against production data.
- Use `<suite>-${RUN_ID}@example.test`, which is reserved and never bounces. Never `@test.com`: it is a real domain, and bounces damage the reputation of the sender. An address that receives real mail never goes in committed code.
- Names are realistic, with no "Test" in them.
- When a test only needs a signed-in person, use `createSignedInPerson` (`apps/web/tests/utils/test-person.ts`): it costs a third of a real sign-up. Use `auth.signUp` when the sign-up or the password is what you test.
- The integration suite runs `analyze` once at the start (`apps/web/tests/integration/global-setup.ts`). A database that just started has no statistics, and the slow plans make the viewer test miss its time limit.

## E2E

- One `*.spec.ts` for each route or feature. The helpers in `apps/web/tests/e2e/auth/helpers/` wrap the `agent-browser` CLI.
- Each spec has its own process and browser session, two at a time. With a shared one, the cleanup of a file left the next one hanging.
- A test of an email flow reads the real email in Mailpit and follows its link or types its code. Poll for the message, use an address of its own and read only its messages. Never clear Mailpit: the other spec may be waiting for its mail.
- `auth.admin.generateLink` sends nothing, so it proves nothing about an email.
- The tests of the sign-up code, the first password and the two links of an email change need `enable_confirmations` on and `E2E_CONFIRMATIONS=1`. Web CI turns both on in a job of their own.
- Delivery through the real provider is not covered: check it by hand after you set up a domain.

## How to prove a screen is live

| Level                                          | What it proves                                             | When                                                                                      |
| ---------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Lint                                           | The screen reads through an approved path                  | Every PR                                                                                  |
| `viewers.integration.test.ts`                  | Its tables announce to the right people and to nobody else | Every PR. A new read or table adds its cases ([supabase-rpc-rls.md](supabase-rpc-rls.md)) |
| Faked connection (`packages/hooks/__tests__/`) | Lost notices, reconnection, closed channels                | Every PR. It grows only when the connection changes                                       |
| Two real browsers (`live-name.spec.ts`)        | The whole path, from one person's save to another's screen | Every push to `dev`. One for the whole app, not one for each screen                       |
| Walk by hand                                   | It updates in front of a person, without flicker           | When the change is visible or touches the connection                                      |

Do the walk in this order, because a save, a click, a tab switch and the timed refetch also read again:

1. Session A opens the screen, waits until it settles, and leaves it untouched and in front.
2. Session B makes the change through the app's own save. A direct write to the database leaves the old server cache of the public settings and legal pages.
3. The screen of A shows it within 5 seconds, twice in a row, so that a timer does not pass by luck.

With `agent-browser`, run `open`, `wait --load networkidle` and then `snapshot -i`. A snapshot taken before hydration returns old refs, and refs expire after any navigation or DOM change.
