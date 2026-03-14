# Migration Safety Protocol

Classify every migration by risk before executing.

## Risk Classification

| Risk | Operations | Precaution |
|------|-----------|------------|
| SAFE | Add nullable column, add index, add table | Deploy directly |
| CAUTION | Add NOT NULL, modify column type, add constraint | Use 3-step pattern (add nullable, backfill, add constraint) |
| DESTRUCTIVE | Drop column, drop table, rename | Requires backup + approval |

## File Naming

Format: `YYYYMMDDHHMMSS_{action}_{object}.sql` — 14-digit UTC timestamp.

Generate: `date -u +%Y%m%d%H%M%S`

BAD: `00000000000000_`, `20260314_` (missing time), `2026031423_` (truncated)

## Before Any Migration

1. Check dependencies: `SELECT * FROM pg_depend WHERE ...`
2. Check RLS policies that reference the column
3. Check triggers that reference the column
4. Check indexes that include the column
5. If dropping: verify no FK references

## Rules

- Always test migrations on dev/staging first
- Include both UP and DOWN migration scripts
- DESTRUCTIVE operations require explicit human approval
- Never rename columns in production -- add new, migrate data, drop old
