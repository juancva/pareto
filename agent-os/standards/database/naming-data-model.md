# Data Model Naming

Tables plural `snake_case`. Fields `snake_case`. IDs `{entity}_id`.
Applies to any database: SQL, NoSQL, Notion, or flat files.

Naming comes after shape. First model the right objects (below), then name them.

## Model business objects, not screens

Shape tables around the business concepts that change independently, NOT around the first screen you build. Schema outlives UI: a wrong column costs a migration + data copy + brittle workflows; wrong UI costs a re-render.

```
# BAD: screen-shaped (Job Details page → one table mirroring the form)
jobs(customer_name, customer_email, engineer_name, invoice_amount, invoice_paid)
# Breaks the moment the client asks for: a 2nd engineer, a 2nd invoice,
# a client login, an invoice lifecycle. Each needs a migration.

# GOOD: business-shaped (each concept that changes independently = its own table)
clients(client_id, name, billing_email)
users(user_id, name)
jobs(job_id, client_id, assigned_engineer_id, status)
invoices(invoice_id, job_id, amount_cents, status, sent_at, paid_at)
```

- One table per concept that has its own lifecycle, permissions, owner, or list of workflows. Not every noun: only independently-changing ones.
- **One-feature-forward test** (before finalizing columns): push the next realistic request through the schema. If it would need renamed fields, copied data, or compensating workflows, restructure now (cheap) instead of after build (expensive). Test ONE realistic next request, not ten imaginary ones (that is over-engineering, see `global/change-burden-of-proof`).
- Cross-stack: same principle in Supabase/Convex/Prisma. The screen is a view over the model, never its definition.

## Tables / Collections

```
# BAD
User, PriceHistories, executionLog, tbl_users, ListingData

# GOOD
users, price_history, execution_logs, listings, cart_items
```

- Always plural: `users` not `user`, `listings` not `listing`
- Always `snake_case`: `price_history` not `priceHistory` or `PriceHistory`
- No prefixes: `users` not `tbl_users` or `t_users`

## Fields / Columns

```
# BAD
firstName, LastName, createdAt, IsActive, SourceListingID

# GOOD
first_name, last_name, created_at, is_active, source_listing_id
```

## ID Fields

```
# BAD
id, ID, listingId, propertyID

# GOOD
listing_id, property_id, user_id, search_id
```

- Format: `{entity_singular}_id`
- Primary key: `listing_id` not just `id` (avoids ambiguity in JOINs)
- Foreign keys: match the source entity name (`user_id` → `users` table)

## Boolean Fields

```
# BAD
active, verified, new, shared

# GOOD
is_active, is_verified, is_new_today, has_parking
```

- Prefix with `is_`, `has_`, or `should_`
- Exception: descriptive compound names (`shared_with_family`)
- Prefer timestamps over booleans for state — see `column-type-decisions`

## Date / Time Fields

```
# BAD
date, created, lastRun, firstSeen

# GOOD
created_at, updated_at, first_seen_at, last_run_at, published_on
```

- `_at` suffix for timestamps (datetime): `created_at`, `deleted_at`
- `_on` suffix for date-only fields: `published_on`, `due_on`

## Select / Enum Values

```
# BAD
"FincaRaiz", "ACTIVE", "Price Drop", "autoMerged"

# GOOD
"fincaraiz", "active", "price_drop", "auto_merged"
```

- `snake_case` lowercase for machine-readable values
- Display labels are a UI concern, not a data concern

## JSON Keys

```json
// BAD — mixing conventions
{ "searchType": "buy", "price_max": 500, "ZonesEnabled": ["a"] }

// GOOD — consistent snake_case
{ "search_type": "buy", "price_max": 500, "zones_enabled": ["a"] }
```

## Database Functions

```
# BAD
getUserProfile, GetUserProfile, get-user-profile

# GOOD
get_user_profile, calculate_price, upsert_listing
```

- Always `snake_case` with `verb_noun` pattern
- RPC parameters: `p_snake_case` (e.g., `p_user_id`, `p_page_size`)

## Rules

- **Tables: plural snake_case** — `users`, `cart_items`, not `User`, `cartItems`
- **Fields: snake_case** — `created_at`, `first_name`, not `createdAt`
- **IDs: `{entity}_id`** — `user_id`, `listing_id`, not just `id`
- **Booleans: `is_`/`has_` prefix** — `is_active`, `has_error`, not `active`
- **Dates: `_at` for datetime, `_on` for date-only** — `created_at`, `published_on`
- **Selects: lowercase snake_case** — `price_drop`, not `Price Drop`
- **JSON keys: snake_case** — consistent with field naming
- **DB functions: snake_case verb_noun** — `get_user_profile`, not `getUserProfile`
- **No table prefixes** — `users` not `tbl_users`
- See also: `naming-conventions` for file/component naming
- See also: `column-type-decisions` for timestamps vs booleans
- See also: `audit-fields` for standard audit columns
