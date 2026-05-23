---
name: CI Security Scanning
description: Three-tool approach for security scanning in CI. CodeQL + npm audit mandatory; Snyk optional for teams with accounts.
domain: global
tech: [nextjs, expo, nodejs, github-actions]
status: accepted
---

# CI Security Scanning

Every CI run for a forkable template MUST include security scanning. Zero scanning is an
unacceptable risk for any template published to public repositories.

Source: synthesis.md SE-01 (build-new reverse engineering, 2026-05-23).

## Tool Selection

| Tool | When to use | Cost |
|------|-------------|------|
| CodeQL | Always: static analysis for JS/TS | Free for public repos (GitHub native) |
| `npm audit --production` | Always: known CVE detection in deps | Free |
| Snyk | When team has account | Free tier available |

## CI Job Structure (GitHub Actions)

Add a dedicated `security` job that runs in parallel with `lint` and `test`:

```yaml
# .github/workflows/web-ci.yml
security:
  name: Security Scan
  runs-on: ubuntu-latest
  permissions:
    security-events: write
    actions: read
    contents: read
  steps:
    - uses: actions/checkout@v4

    - name: Initialize CodeQL
      uses: github/codeql-action/init@v3
      with:
        languages: javascript-typescript
        queries: security-extended

    - name: Autobuild
      uses: github/codeql-action/autobuild@v3

    - name: Perform CodeQL Analysis
      uses: github/codeql-action/analyze@v3
      with:
        category: /language:javascript-typescript

    - name: npm audit (production deps only)
      run: npm audit --production --audit-level=high
      working-directory: apps/web
```

## npm audit Thresholds

| Level | Gate |
|-------|------|
| `critical` | Block merge (always) |
| `high` | Block merge (default) |
| `moderate` | Warn only (not blocking) |
| `low` | Ignore in CI |

Use `--audit-level=high` in CI. Never use `--audit-level=low` in a template.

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

`npm audit` catches: known CVEs in transitive dependencies (the kind CodeQL misses because
they are not in your source code).

## Rules

- Every public template MUST have CodeQL + `npm audit --production` in CI.
- The `security` job runs in parallel with `lint` and `test`, not sequentially after them.
- `--audit-level=high` minimum; never suppress critical findings.
- CodeQL requires `permissions: security-events: write` at the job level.
- Never add `npm audit` to the `devDependencies` audit scope in CI (`--production` flag only).
- See also: `global/dependency-audit-discipline` for ongoing dep hygiene outside CI.
- See also: `global/pre-fork-security-checklist` for fork-time security gates.
