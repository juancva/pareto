# Supabase Foundation Doc Sync

When any of these files are created or modified in this project:

- `supabase/migrations/*.sql`
- `supabase/config.toml`
- `supabase/seed.sql`

Update `docs/database/supabase-foundation.md` to reflect the change:

- New extension → add to Extensions table
- New table → add to Core Tables table with phase and status
- New trigger function → add to Trigger Functions section
- New RPC function → add to RPC Functions section
- RLS policy changes → update RLS Architecture section
- Config changes → update Environment Strategy section
- New Storage bucket → add to "Future Buckets" table in Section 9 (update status from Planned to Shipped when migration lands)

This doc is the single-page reference for all Supabase setup in the project. It must stay in sync with the actual migrations.
