# Auto-suggest /smoke-test

After completing implementation or deployment, proactively suggest the appropriate smoke test mode.

## Suggest `/smoke-test --local` after

- Builder agent finishes (step 2 complete, code committed)
- `/full-review-loop` passes (all reviewers approve)
- User says "ready to test", "listo para deploy", "done building", "feature complete"

Format:

```
Quick sanity check? Run `/smoke-test` to verify critical paths still work (health, auth, core CRUD).
```

## Suggest `/smoke-test --remote` after

- `/ship-feature` completes
- User says "just deployed", "ya hice deploy", "pushed to production", "deployed to staging"
- `/gcp-verify-deploy` completes

Format:

```
Post-deploy validation? Run `/smoke-test --remote` to verify the deploy works in production/staging.
```

## Do NOT suggest when

- Documentation-only changes
- Config-only changes (.env, package.json scripts, CI)
- Test-only changes
- User explicitly skipped testing ("ship it", "no need to test")
- `/smoke-test` already ran in this session
- The project has no runnable server (pure documentation repos, Bubble projects)
