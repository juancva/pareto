# Validation: Defense in Depth

Never rely solely on application-layer validation. Database constraints catch what the app misses.

## Validation Placement

| What to validate | Where | Why |
|-----------------|-------|-----|
| Field format, UX feedback | Zod schemas (app layer) | Fast feedback, good error messages |
| Single-column rules (range, enum, non-empty) | CHECK constraints | DB-level enforcement, no code needed |
| Cross-table / cross-field business rules | BEFORE triggers | Can query other tables, raise exceptions |
| Row-level access (who can read/write) | RLS policies | Auth enforcement, not data validation |

## Rules

- CHECK for single-column rules (type, range, enum values)
- BEFORE trigger for multi-table business rules
- If data corruption = financial loss, validate at DB layer
- Application validation is for UX, DB validation is for integrity
- Both layers should agree -- same rules, different enforcement points
