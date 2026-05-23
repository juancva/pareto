---
name: CI Security Scanning
description: Mandatory security scanning baseline for forkable templates. CodeQL + dep audit (npm/pnpm) in CI + Dependabot for auto-updates + SECURITY.md for disclosure. Snyk optional.
domain: global
tech: [nextjs, expo, nodejs, github-actions]
status: accepted
---

# CI Security Scanning

Every CI run for a forkable template MUST include security scanning. Zero scanning is an
unacceptable risk for any template published to public repositories. The baseline is three
companion artifacts that must ship together:

1. `.github/workflows/security.yml` (or a `security` job inside an existing workflow)
2. `.github/dependabot.yml` for automated dependency PRs
3. `.github/SECURITY.md` with a vulnerability disclosure policy

Without all three, the template has gaps: scanning catches new issues, Dependabot keeps deps
fresh between scans, SECURITY.md gives external reporters a non-public channel.

Source: synthesis.md SE-01 (build-new reverse engineering, 2026-05-23). Implemented in Pareto
on 2026-05-23 (PR `feat/security-ci`).

## Tool Selection

| Tool | When to use | Cost |
|------|-------------|------|
| CodeQL | Always: static analysis for JS/TS | Free for public repos (GitHub native) |
| `npm audit --production` or `pnpm audit --prod` | Always: known CVE detection in deps | Free |
| Dependabot | Always: weekly auto-PRs for outdated deps + actions | Free (GitHub native) |
| SECURITY.md | Always: disclosure channel for external reporters | Free (markdown) |
| Snyk | When team has account | Free tier available |

## Dedicated Workflow (recommended for monorepos)

For monorepo templates (Pareto, Turbo-based, etc.) the cleanest pattern is a dedicated
`.github/workflows/security.yml` rather than adding a job to the existing app workflow. This
separates concerns: web-ci runs lint/test/build on code changes, security.yml runs scanning
on every push + on a schedule (catches CVEs that appear without commits).

```yaml
# .github/workflows/security.yml
name: Security Scan

on:
  pull_request:
    branches: [dev, main]
  push:
    branches: [dev, main]
  schedule:
    # Daily 06:00 UTC catches CVEs published overnight
    - cron: '0 6 * * *'
  workflow_dispatch:

permissions:
  contents: read
  security-events: write
  actions: read

concurrency:
  group: security-${{ github.ref }}
  cancel-in-progress: true

jobs:
  codeql:
    name: CodeQL Analysis
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v6
      - uses: github/codeql-action/init@v3
        with:
          languages: javascript-typescript
          queries: security-extended
      - uses: github/codeql-action/autobuild@v3
      - uses: github/codeql-action/analyze@v3
        with:
          category: /language:javascript-typescript

  audit:
    name: Dependency Audit
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v6
      - uses: pnpm/action-setup@v6      # or skip for npm projects
      - uses: actions/setup-node@v6
        with:
          node-version-file: '.nvmrc'
          cache: 'pnpm'                  # or 'npm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm audit --prod --audit-level=high
        # npm equivalent: npm audit --production --audit-level=high
```

## Embedded Job (acceptable for single-app repos)

For single-app templates, the legacy pattern of a `security` job inside the existing
workflow is acceptable:

```yaml
# .github/workflows/web-ci.yml (single-app variant)
security:
  name: Security Scan
  runs-on: ubuntu-latest
  permissions:
    security-events: write
    actions: read
    contents: read
  steps:
    - uses: actions/checkout@v6
    - uses: github/codeql-action/init@v3
      with:
        languages: javascript-typescript
        queries: security-extended
    - uses: github/codeql-action/autobuild@v3
    - uses: github/codeql-action/analyze@v3
      with:
        category: /language:javascript-typescript
    - run: npm audit --production --audit-level=high
      working-directory: apps/web
```

## Package Manager Variants

The audit step adapts to the project's package manager. Both forms gate at the same severity
threshold (`high`) and exclude dev dependencies:

| Manager | Command | Notes |
|---------|---------|-------|
| npm | `npm audit --production --audit-level=high` | Run from package root; `--production` excludes devDeps |
| pnpm | `pnpm audit --prod --audit-level=high` | Run from workspace root; `--prod` is the pnpm alias for production-only |
| yarn classic | `yarn audit --level=high --groups=dependencies` | `--groups=dependencies` excludes devDeps |
| yarn berry | `yarn npm audit --severity=high --environment=production` | New CLI surface |
| bun | `bun audit` (limited coverage as of 2026) | Verify support before relying on it as a gate |

For monorepos with multiple `package.json` files, pnpm audits the entire workspace from the
root by default. If false positives from one app block CI, scope with workspace filter:
`pnpm --filter @scope/app... audit --prod --audit-level=high`.

## Severity Thresholds

| Level | Gate |
|-------|------|
| `critical` | Block merge (always) |
| `high` | Block merge (default) |
| `moderate` | Warn only (not blocking) |
| `low` | Ignore in CI |

Use `--audit-level=high` in CI. Never use `--audit-level=low` in a template; the noise will
train contributors to ignore findings.

## Companion: Dependabot Config

Scanning catches what is broken NOW. Dependabot prevents the gap from forming by opening
weekly PRs against outdated deps. Without it, the template ages out of patch coverage in
weeks.

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: "npm"  # or "pnpm" if supported in your GitHub plan
    directory: "/"
    schedule:
      interval: "weekly"
      day: "monday"
    open-pull-requests-limit: 5
    target-branch: "dev"           # match the project git topology
    labels: ["dependencies", "automated"]
    commit-message:
      prefix: "chore(deps)"

  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
      day: "monday"
    open-pull-requests-limit: 3
    target-branch: "dev"
    labels: ["dependencies", "github-actions"]
    commit-message:
      prefix: "chore(actions)"
```

Notes:

- `target-branch` MUST match the project's working branch (e.g., `dev` for `feat/* -> dev -> main`).
- `open-pull-requests-limit` caps avalanche: too high overwhelms forks, too low starves them.
- `package-ecosystem: "npm"` works for pnpm projects too: GitHub uses it for any node-modules
  lockfile detection. Only switch to `"pnpm"` if your GitHub plan supports it explicitly.

## Companion: SECURITY.md

Disclosure policy. Tells external reporters where to send vulnerabilities WITHOUT opening a
public issue. GitHub also surfaces the file as a tab on the repo when present.

Minimum structure:

```markdown
# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability:

1. Do NOT open a public issue.
2. Report privately via GitHub Security Advisory: [Create new advisory](https://github.com/<owner>/<repo>/security/advisories/new)
3. Or email: security@<your-domain>

## Response Timeline

- Acknowledgment: within 72 hours
- Initial assessment: within 7 days
- Fix or disclosure plan: within 30 days for critical, 90 days for high

## Scope

This policy covers the <project> template repository. Forks: report to the fork owner.

## Out of Scope

- Vulnerabilities in third-party dependencies (report upstream; Dependabot tracks here)
- Social engineering attacks
- Issues requiring physical access
```

For templates, keep `<owner>`, `<repo>`, and `<your-domain>` as placeholders. Forks replace
them at fork-time (per the project's fork checklist).

## Snyk (Optional)

Add only if the team has a Snyk account. Do not block the pipeline on Snyk findings alone;
use it as a complementary signal:

```yaml
- name: Snyk scan
  uses: snyk/actions/node@master
  env:
    SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}
  with:
    args: --severity-threshold=high
```

## What CodeQL Catches

- SQL injection via string concatenation
- XSS via unescaped user input in JSX
- Path traversal in file operations
- Hardcoded credentials (regex-based)
- Prototype pollution

`npm audit` / `pnpm audit` catches: known CVEs in transitive dependencies (the kind CodeQL
misses because they are not in your source code).

## Trigger Strategy

| Trigger | When | Why |
|---------|------|-----|
| `pull_request` (target: `dev`, `main`) | Every PR | Catch new issues before merge |
| `push` (branches: `dev`, `main`) | Post-merge | Catch issues introduced through other channels (revert, force-push) |
| `schedule` | Daily 06:00 UTC, OR weekly Mon 09:00 UTC | Catch CVEs that appear without commits |
| `workflow_dispatch` | On demand | Manual re-run after a fix or config change |

NEVER use `pull_request_target` for security scanning. It runs with secrets exposed and can
leak credentials to malicious forks. Use `pull_request` only.

## Rules

- Every public template MUST have `.github/workflows/security.yml` (or equivalent embedded
  job) + `.github/dependabot.yml` + `.github/SECURITY.md`.
- The security workflow runs in parallel with lint/test (never sequential).
- `--audit-level=high` minimum; never suppress critical findings.
- CodeQL requires `permissions: security-events: write` at the job level (NOT only top-level).
- The audit step excludes devDependencies (`--production` / `--prod`).
- NEVER `pull_request_target` for scanning (secret leak to forks).
- Schedule MUST be present (daily or weekly): catches no-commit CVE drift.
- See also: `global/dependency-audit-discipline` (full pinning/cadence policy outside CI).
- See also: `global/pre-fork-security-checklist` (fork-time security gates).
