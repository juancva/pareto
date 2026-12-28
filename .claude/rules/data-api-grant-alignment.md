---
description: "Every new public table or function in a migration needs explicit grants. Without them the Data API answers 404 / 42501."
paths:
  - "supabase/migrations/**"
---

# Data API Grant Alignment

New objects in `public` get no grants here, so a missing one shows up only when a client calls it. Put the grants in the same migration as the object. Background: `docs/standards/database.md`, "New object grants".

```sql
ALTER TABLE public.your_table ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.your_table FORCE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.your_table TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.your_table TO service_role;

REVOKE EXECUTE ON FUNCTION public.your_fn(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.your_fn(uuid) TO authenticated;
```

- Each table also needs a `SELECT` policy.
- Never grant a client role a write on a table (ADR-0140). `table-privileges.integration.test.ts` fails if you do.
- Grant to `anon` only what a visitor needs, with a policy for `anon`.
- A serial column needs `GRANT USAGE, SELECT ON SEQUENCE` for `service_role`.

## An object that clients must not reach

Do not explain it in a `--` comment. The statement and a check say it:

- **Function:** `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated`, and add it to the `d1_no_anon_no_auth` list in `scripts/verify-post-squash-hardening.sql`. A function that clients may call gets a row in `callable-functions.integration.test.ts` instead.
- **Broadcast topic:** add its policy to the `b_topic_policies` list of the same script, in alphabetical order.
- **Table:** grant only `service_role`. If the reason is not obvious from its name, use `COMMENT ON TABLE`.
