# Package Management & Dependency Strategy

Every dependency is a liability. Add intentionally, update regularly, audit constantly.

## Before Adding a Package

```
Checklist (ask yourself before `pnpm add`):
[ ] Can I do this in <20 lines without a library?
[ ] Is it actively maintained? (last commit < 6 months)
[ ] How many weekly downloads? (> 10K is a good sign)
[ ] What's the bundle size? (check bundlephobia.com)
[ ] Does it have TypeScript types? (built-in or @types/*)
[ ] How many dependencies does IT have? (fewer = better)
```

## Lock File Rules

- **Always commit `pnpm-lock.yaml`** — guarantees everyone gets same versions
- **Never manually edit** the lock file — let pnpm manage it
- **If lock file has conflicts** after merge: delete it, run `pnpm install`, commit the new one
- **CI uses `--frozen-lockfile`** — fails if lock file is out of sync with package.json

## When to Remove a Package

- You're not importing it anywhere (dead dependency)
- It hasn't been updated in >1 year
- It has critical vulnerabilities with no fix
- You only use 1 function from a huge library
- A lighter alternative exists

```bash
# Find unused dependencies
npx depcheck
```

## AI Agent Rules

- **Never add a package without checking the checklist above**
- **Prefer built-in solutions**: `fetch` over `axios`, `crypto.randomUUID()` over `uuid`
- **Check if the project already has a similar package** before adding a new one
- **When suggesting packages, include**: name, weekly downloads, bundle size, last update
- **Don't install packages "just in case"** — only what's needed for the current task

## Rules

- **Lock file always committed** — `pnpm-lock.yaml` in git, `.npmrc` if customized
- **Monthly audit** — `pnpm audit` + `pnpm outdated` (create a recurring reminder)
- **Major updates need testing** — run full test suite after a major version bump
- **Fewer dependencies = better** — every package is an attack surface
- **pnpm over npm** — faster, stricter, disk-efficient, better monorepo support
- **Never install from unknown sources** — verify package name (typosquatting is real)
- See also: `security-first` for general security practices
