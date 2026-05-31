---
name: Vendor Placeholder Strings
description: Forkable templates MUST NOT ship vendor-specific placeholder strings (owner names, bundle identifiers, example.com) in fork-critical files. Each such string blocks the first build of every fork.
domain: global
tech: [global]
status: active
---

# Vendor Placeholder Strings

## Why this exists

A forkable template ships with placeholder values in files the fork must edit before its first build. Common offenders:

- `apps/mobile/app.json` -> `expo.owner: "pareto-owner"`. EAS rejects builds until this is the actual Expo organization.
- `apps/mobile/app.json` -> `ios.bundleIdentifier: "com.pareto.mobile"`. Apple rejects builds until the fork's reverse-DNS prefix is set.
- `apps/web/.env.example` -> `NEXT_PUBLIC_SITE_URL=https://example.com`. The fork has to find and replace.
- `package.json` `repository.url`, `homepage`, `author`. Stale URLs point to the template author.

Each placeholder is a small friction. Combined, they are a Day-1 onboarding gauntlet that wastes hours and frustrates the fork. A template should be either:

- **Self-renaming via fork script.** A `scripts/fork-init.sh` that prompts for owner/slug/identifier and rewrites every offender atomically.
- **Documented with a fork checklist.** A `docs/fork-checklist.md` listing every file + line + variable to change, with grep commands to verify.

The bare-minimum bar is: the template never ships an unflagged placeholder. Each placeholder is either explicitly part of the template identity (the template's `package.json` name field) OR flagged for rename.

## Trigger

Flag when reviewing or releasing a template that contains:

- Vendor-specific strings in fork-critical files: `apps/*/app.json`, `apps/*/package.json`, `package.json` (root), `.env.example` files, EAS config (`eas.json`), CI configs (`.github/workflows/`).
- Strings matching known placeholder patterns: `<template-name>-owner`, `your-app`, `your-company`, `acme`, `example.com`, `me@example.com`, `john.doe`, `replace-this`, `TBD`.
- Repository URLs, homepage URLs, author fields pointing to the template author (when the fork is not the template author).

Skip when:

- The string is the template's own canonical identifier (the template's own `package.json` `name: "pareto"` is correct for the template repo).
- The string is in a documentation file describing what the fork must rename (the doc itself is the cure).
- The string is inside a commented-out example or a code comment annotated `// example`.

## Rule

For each fork-critical file, do ONE of:

### Option A: Provide a fork script

```bash
# scripts/fork-init.sh
#!/bin/bash
set -e

read -p "Expo organization slug: " EXPO_OWNER
read -p "Reverse-DNS prefix (e.g., com.acme): " BUNDLE_PREFIX
read -p "App slug: " APP_SLUG

sed -i.bak "s/pareto-owner/$EXPO_OWNER/g" apps/mobile/app.json
sed -i.bak "s/com.pareto.mobile/${BUNDLE_PREFIX}.mobile/g" apps/mobile/app.json
# ... continue for every placeholder
```

### Option B: Document a fork checklist

```markdown
# docs/fork-checklist.md
- [ ] Replace `pareto-owner` in `apps/mobile/app.json` with your Expo organization.
- [ ] Replace `com.pareto.mobile` in `apps/mobile/app.json` (2 occurrences) with `<your-prefix>.mobile`.
- [ ] Replace `https://example.com` in `apps/web/.env.example` with your domain.
- [ ] Set `extra.eas.projectId` in `apps/mobile/app.json` after `eas project:init`.

Verify with:
\`\`\`
grep -rn "pareto-owner\|com.pareto.mobile\|example.com" apps/
\`\`\`
Expected after fork: zero hits.
```

### Option C: Use env vars at build time

```json
// apps/mobile/app.json (preferred over hard-coded strings)
{
  "expo": {
    "owner": "$EXPO_OWNER",
    "ios": { "bundleIdentifier": "$BUNDLE_ID" }
  }
}
```

Combined with a `.env.example` that lists the required vars.

## Anti-patterns to flag

- Vendor-specific string in a fork-critical file with no script and no checklist.
- `app.json` placeholders mixed with real config in the same file, requiring careful manual edits.
- "It works on my machine" defense: the template author hard-coded their own values and the fork inherits broken state.
- Fork checklist that lists files but no `grep` command to verify.

## Cross-references

- Skill: `template-readiness` Dimension 2 audits `.env.example`; this standard extends to all fork-critical files.
- Skill: `polish-template` Tier 1 includes a vendor-placeholder check at audit time.
- Sister standard: `agent-os/standards/global/dev-vs-prod-config-split.md` (when the placeholder is a runtime config value, prefer env var).

## Verification

```bash
# Template-author check (run before each release tag)
grep -rn "<template-owner-slug>\\|com\\.<template>\\.\\|your-app\\|your-company\\|example\\.com\\|acme\\|me@example" \
  apps/mobile/app.json apps/web/.env.example apps/web/package.json package.json
# Expected: zero hits OR each hit is annotated with a fork-checklist line that covers it.
```

Pre-release CI gate: fail the release if any hit lacks a corresponding fork-checklist entry.
