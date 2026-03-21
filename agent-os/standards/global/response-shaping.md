# Response Shaping: Named DTO Tiers

Max 3 tiers per entity (Ref, Summary, Detail). Define type signatures upfront when creating entities; implement mappers and RPCs on-demand as consumers need them.

## The 3 Tiers

| Tier | Fields | When to use | TS naming | SQL naming |
|------|--------|-------------|-----------|------------|
| **Ref** | `id` + 1-2 display fields (max 3) | FK references in other resources, dropdowns, avatar chips | `ProfileRef` | `get_profile_ref()` |
| **Summary** | 5-8 fields for card/list views | Collection endpoints, embeds in other resources | `ProfileSummary` | `get_profiles()` |
| **Detail** | All authorized fields | Single-resource endpoints, create/update responses | `Profile` (or `ProfileDetail`) | `get_profile_by_id()` |

`id` is always included in every tier. Without it, cache normalization breaks (React Query, Apollo), list navigation is impossible, and Ref types become useless as FK references.

## Type Definition Pattern (Omit/Pick)

```ts
// Source of truth: generated from DB schema via `supabase gen types`
import { Database } from '@/lib/database.types'
type ProfileRow = Database['public']['Tables']['profiles']['Row']

// Detail: Omit infrastructure fields (new columns auto-included)
export type ProfileDetail = Omit<ProfileRow, 'hashed_password' | 'stripe_customer_id'>

// Summary: Pick explicit fields (new columns require conscious decision)
export type ProfileSummary = Pick<ProfileRow,
  'id' | 'full_name' | 'avatar_url' | 'email' | 'role' | 'created_at'
>

// Ref: Pick minimal fields (rarely changes)
export type ProfileRef = Pick<ProfileRow, 'id' | 'full_name' | 'avatar_url'>
```

**Why Omit for Detail, Pick for Summary/Ref:**
- Detail uses `Omit<>` so new columns are automatically included. Only infrastructure fields (passwords, internal IDs, Stripe keys) are excluded.
- Summary and Ref use `Pick<>` so new columns require an explicit decision to include. This prevents list payloads from growing silently.
- Removing a column from the DB causes a TypeScript error in `Pick<>` types. `tsc --noEmit` catches this automatically.

## Decision Flow

```
Creating a new entity/table?
  YES, 6+ fields --> define all 3 tier types upfront (~15 lines)
  YES, 4-5 fields --> 1 type is enough (tiers would be nearly identical)

Does this entity appear as FK in other resources?
  YES --> implement Ref mapper/RPC when the first consumer needs it
  NO  --> skip Ref until needed

Does a list endpoint need fewer fields than detail?
  YES --> implement Summary mapper/RPC
  NO  --> Summary = Detail; split when payload becomes measurably heavy
```

## Naming Convention

| Layer | Ref | Summary | Detail |
|-------|-----|---------|--------|
| TypeScript type | `ProfileRef` | `ProfileSummary` | `Profile` or `ProfileDetail` |
| SQL RPC | `get_profile_ref()` | `get_profiles()` | `get_profile_by_id()` |
| Xano function | `get_profile_ref` | `get_profiles` | `get_profile` |
| React hook | (inline) | `useProfiles()` | `useProfile(id)` |

The Detail type can drop the "Detail" suffix when it is the primary shape for the entity. `Profile` is cleaner than `ProfileDetail` when there is no ambiguity.

Use the same field names across all tiers. Summary fields are always a subset of Detail fields.

## SQL Pattern

```sql
-- BAD: returns all columns for a list
CREATE FUNCTION get_profiles()
RETURNS SETOF profiles AS $$
  SELECT * FROM profiles;
$$ LANGUAGE sql;

-- GOOD: explicit columns per tier
CREATE FUNCTION get_profiles()
RETURNS TABLE(id uuid, full_name text, avatar_url text, email text, role text, created_at timestamptz) AS $$
  SELECT id, full_name, avatar_url, email, role, created_at
  FROM profiles
  WHERE deleted_at IS NULL;
$$ LANGUAGE sql;

CREATE FUNCTION get_profile_by_id(p_id uuid)
RETURNS json AS $$
  SELECT json_build_object(
    'id', p.id,
    'full_name', p.full_name,
    'avatar_url', p.avatar_url,
    'email', p.email,
    'role', p.role,
    'bio', p.bio,
    'phone', p.phone,
    'created_at', p.created_at,
    'updated_at', p.updated_at
  )
  FROM profiles p
  WHERE p.id = p_id AND p.deleted_at IS NULL;
$$ LANGUAGE sql;
```

## Xano Pattern

Xano has no type system or codegen. The "projection" is simply which fields you include in the response step.

- Use separate endpoints for list vs detail (preferred for clarity)
- Or use a single function with a `view` input parameter (`summary` | `detail`)
- Always select explicit columns in the response, never return the full record for list endpoints

## Supabase QueryData Pattern

When using Supabase client-side queries (not RPCs), derive types from the query itself:

```ts
import { createClient } from '@/lib/supabase/server'
import type { QueryData } from '@supabase/supabase-js'

const supabase = createClient()

const profileSummaryQuery = supabase
  .from('profiles')
  .select('id, full_name, avatar_url, email, role, created_at')

export type ProfileSummary = QueryData<typeof profileSummaryQuery>
```

This keeps the TypeScript type and the actual query in sync automatically.

## Tier Sync Lifecycle

When a migration adds or removes columns:

- **Column removed:** `Pick<>` types cause a TypeScript compilation error. `tsc --noEmit` catches it. Fix the Pick type.
- **Column added:** Detail tier (Omit pattern) includes it automatically. For Summary and Ref (Pick pattern), decide explicitly whether to include the new column. The enforcement rule prompts this decision.

## Admin Fields

There is no 4th "Admin" or "Full" tier. Admin-specific fields (audit trails, soft-delete flags, internal scores) are handled separately:

- **Serialization groups** applied at the controller/service level based on user role
- **Separate admin endpoints** (`/admin/users/:id`) that return additional operational fields
- Infrastructure fields (`hashed_password`, `stripe_customer_id`, `internal_score`) never appear in any API response, not even for admins (OWASP BOPLA)

## Anti-patterns

```ts
// BAD: returning all 20 columns for a list of 50 items when cards show 4 fields
const { data } = await supabase.from('profiles').select('*')

// BAD: 4+ tiers for one entity
type ProfileMicro = ...    // over-engineering
type ProfileSlim = ...     // just use Ref
type ProfileSummary = ...
type ProfileDetail = ...
type ProfileFull = ...     // never return everything

// BAD: Ref with 8 fields (that is a Summary, not a Ref)
type ProfileRef = Pick<ProfileRow, 'id' | 'full_name' | 'avatar_url' | 'email' | 'role' | 'bio' | 'phone' | 'created_at'>

// BAD: different field names across tiers
type ProfileSummary = { name: string }   // "name"
type ProfileDetail = { fullName: string } // "fullName" -- inconsistent

// BAD: "admin gets everything" tier
type ProfileAdmin = ProfileRow  // exposes hashed_password, stripe_customer_id

// GOOD: admin sees operational fields via separate endpoint, infrastructure fields excluded
type ProfileAdminView = Omit<ProfileRow, 'hashed_password' | 'stripe_customer_id'> & {
  deleted_at: string | null  // admin can see soft-delete status
  login_count: number        // admin can see operational metrics
}
```

## Onboarding Existing Projects

When a project has entities/tables but no DTO tier types defined:

1. **Define the types** (TypeScript interfaces or Zod schemas) without touching existing functions, RPCs, or endpoints
2. **All new code** uses the DTO types from the moment they are created
3. **Existing code** is not modified. Flag as `[improvement: nice-to-have]` when touched for other reasons
4. **Migration is incremental:** when editing an existing function/endpoint for another reason (bug fix, new feature), present a pros/cons/risk analysis for aligning with DTO types. Never migrate without explicit human approval

## Rules

- **Max 3 tiers** per entity: Ref, Summary, Detail. If you need more, decompose the entity
- **`id` in every tier** -- no exceptions for response types (request DTOs for creates may omit it)
- **Define types upfront** (~15 lines per entity with 6+ fields). Implement mappers on-demand
- **Detail = Omit, Summary/Ref = Pick** -- new columns auto-included in Detail, explicit in Summary/Ref
- **Same field names across tiers** -- Summary fields are always a subset of Detail fields
- **Transformation at hook/service boundary** -- snake_case from DB, camelCase in app. Transform once
- **SQL RPCs select explicit columns** -- never `SELECT *` for list endpoints
- **No 4th Admin tier** -- admin fields via serialization groups or separate endpoints
- **Infrastructure fields never in responses** -- passwords, internal IDs, third-party keys stay server-side
- **Never auto-migrate existing code** -- flag and present analysis; human decides
- See also: `response-envelope` for the wrapper structure (`{ data, error }`)
- See also: `type-safe-rpc` for DTO transformation at hook boundary
- See also: `query-anti-patterns` for `SELECT *` and N+1 patterns
- See also: `rpc-first` for when to use RPC vs direct table access
- See also: `code-quality` for "DTOs never leak to UI"
