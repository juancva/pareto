---
ID: ADR-0068
TITLE: Legal Pages Default Content and Publish Behavior
AI_CONTEXT: Load when working on legal pages (terms, privacy), the LegalPageEditor component, or the is_published field on legal_pages table
DEPENDENCIES:
  - docs/decisions/0062-backend-layer-selection.md
---

# 0068. Legal Pages Default Content and Publish Behavior

**Date:** 2026-04-12
**Status:** accepted

## Context and Problem Statement

Blueprint ships legal pages (Terms of Service, Privacy Policy) as blank placeholders with `is_published = false`. Forkers had to write content from scratch and manually toggle a "Published" switch in the admin UI before pages became visible. This created friction: legal pages should be ready to customize, not ready to build. The Published toggle also added complexity that most apps do not need.

## Considered Options

- **Ship generic content + always-published on save**: Seed the migration with production-ready generic HTML (placeholders for app-specific values), remove the Published toggle from the UI, and always save with `is_published = true`. Pages are live as soon as the forker saves their customized content.
- **Ship blank placeholders + keep Published toggle**: Forker writes content, then explicitly publishes. The toggle gives fine-grained control over visibility.
- **Ship generic content + keep Published toggle**: Seed with generic content but keep the toggle so admins can unpublish pages.

## Decision Outcome

**Chosen:** Ship generic content + always-published on save.

Rationale: legal pages are required for any production app and should not be withheld from users. Unpublishing a Terms of Service or Privacy Policy is a rare edge case that does not justify the added UI complexity for all forks. The `is_published` column remains in the DB schema and RPC signature for forward compatibility, but is not exposed in the admin UI. Forkers that need granular publish control can re-add the toggle in under 5 minutes.

### Content approach

- Two migrations handle legal pages: `20260406034515_legal_pages.sql` (schema + INSERT with placeholders) and `20260412172855_legal_pages_default_content.sql` (UPDATE with full HTML content + `is_published = true`)
- Content covers 13 sections (ToS) and 14 sections (Privacy Policy), GDPR-aware
- Placeholders: `[App Name]`, `[Company Name]`, `[Contact Email]`, `[Website URL]`, `[Last Updated Date]`, `[Jurisdiction]`
- Both pages ship with a disclaimer: "This document is a template and does not constitute legal advice."

### Consequences

- Forkers get immediately visible legal pages after `pnpm supabase db reset`; they only need to customize placeholders, not write from scratch
- The `is_published` field is preserved in DB and RPC; future forks can re-expose the toggle without a migration
- `LegalPageEditor` component is simpler: no `isPublished` prop, no `published` state, no Switch/Label imports
- All saves set `is_published: true`; there is no way to unpublish from the admin UI without code changes
