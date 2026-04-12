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

## pnpm Workspaces

When the project is a Turborepo monorepo, pnpm workspaces manage multi-package dependencies.

### pnpm-workspace.yaml

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

### Key patterns

- **`--filter` flag:** Run scripts in a specific package: `pnpm --filter web dev`, `pnpm --filter @repo/hooks build`.
- **`workspace:*` protocol:** Internal dependencies reference each other with `"@repo/hooks": "workspace:*"` in `package.json`. This resolves to the local package, not npm.
- **Root package.json has devDeps only:** Tools that run at the repo level (turbo, typescript, eslint) live in the root. App dependencies live in their own `package.json`.
- **`pnpm install` at root:** Always run from the repo root. It installs all workspace packages in one pass.
- **Lock file:** A single `pnpm-lock.yaml` at the root covers the entire monorepo. Same rules apply (always commit, never edit manually).
