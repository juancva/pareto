# Feature Flag Lifecycle

Every flag follows: create → dev-only → scheduled → active → deprecated → removed.
Naming: `domain_feature` (no `enable_` prefix). Boolean only. Default false.

## Lifecycle Stages

```
create (default false)
  → developer-only (visible to devs via allowed_domains)
    → scheduled release (enabled_from / enabled_until)
      → active (enabled = true for all)
        → deprecated (deprecated_at set, affected_areas populated)
          → removed (code cleanup + DB migration DELETE)
```

## Naming Convention

```
GOOD: admin_user_creation, search_fuzzy_matching, portal_bulk_upload
BAD:  enable_admin_users, isSearchFuzzy, BULK_UPLOAD_FLAG
```

Rules: `domain_feature` format, snake_case, no `enable_`/`is_` prefix.
Follows LaunchDarkly, PostHog, Unleash industry standard.

## Schema

```sql
CREATE TABLE feature_flags (
  id              text PRIMARY KEY,          -- 'admin_user_creation'
  enabled         boolean NOT NULL DEFAULT false,
  developer_only  boolean NOT NULL DEFAULT true,
  allowed_domains text[] DEFAULT '{}',       -- ['localhost', 'staging.app.com']
  enabled_from    timestamptz,               -- scheduled activation
  enabled_until   timestamptz,               -- scheduled deactivation
  deprecated_at   timestamptz,               -- marks for removal
  affected_areas  text[] DEFAULT '{}',       -- ['admin-panel', 'search']
  created_at      timestamptz NOT NULL DEFAULT now()
);
```

## Rules

- Boolean only (no string/number flags)
- Default `false` in code if flag missing (fail closed)
- One flag per feature, not one flag per component
- AI agent should populate `affected_areas` when modifying flagged code
