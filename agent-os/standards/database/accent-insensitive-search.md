# Accent-Insensitive Search

Strip diacritics from both stored data and search input so "martinez" finds "Martínez" and "munoz" finds "Muñoz". Orthogonal to the search tier (works with ILIKE, pg_trgm, or tsvector).

## When to Use

- Any ILIKE search on columns that may contain accented characters (names, addresses, free-text)
- Any application targeting Spanish, Portuguese, French, German, or other Latin-script languages with diacritics
- NOT needed for columns with controlled values (enum-like action types, entity_type codes)

## Implementation Pattern

### 1. Enable unaccent extension

```sql
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;
```

### 2. Immutable wrapper function

PostgreSQL's built-in `unaccent()` is STABLE (depends on dictionary files), so it cannot be used in index expressions. An immutable wrapper is the standard PostgreSQL pattern:

```sql
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
SET search_path = extensions
AS $$ SELECT extensions.unaccent($1) $$;
```

- **One-argument form** uses the default dictionary (no need to specify `'unaccent'` dictionary name)
- **STRICT** returns NULL for NULL input (no extra NULL handling needed in queries)
- **SET search_path = extensions** because the function body only calls `extensions.unaccent()`

### 3. Functional GIN indexes

Replace raw-column GIN trgm indexes with functional indexes:

```sql
-- Drop existing
DROP INDEX IF EXISTS idx_profiles_first_name_trgm;

-- Recreate as functional
CREATE INDEX idx_profiles_first_name_trgm
  ON public.profiles USING gin (public.immutable_unaccent(first_name) gin_trgm_ops);
```

The index stores trigrams of the unaccented value. Queries using `immutable_unaccent(column)` match the index expression exactly, enabling GIN BitmapOr.

### 4. RPC search pattern

Pre-compute the unaccented search term once per call:

```sql
DECLARE
  v_unaccent_search text;
BEGIN
  -- After sanitizing search input:
  v_unaccent_search := public.immutable_unaccent(v_safe_search);

  -- In WHERE clauses:
  WHERE public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
     OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
```

**Pre-computation matters:** storing the result in a variable makes the single evaluation explicit instead of relying on planner optimization of immutable function calls with constant arguments.

## Character Behavior

| Input      | Output | Notes                                      |
| ---------- | ------ | ------------------------------------------ |
| é, è, ê, ë | e      | All diacritics stripped                    |
| ñ          | n      | Correct for search ("munoz" finds "Muñoz") |
| ü, ù, û    | u      | German umlauts, French accents             |
| ç          | c      | French/Portuguese cedilla                  |
| á, à, â, ã | a      | Portuguese/Spanish/French                  |

**`ñ` note:** In Spanish, `ñ` is a distinct letter (not an accented `n`). However, for search purposes, mapping `ñ→n` is correct behavior: users searching "munoz" expect to find "Muñoz". The data is NOT modified; only the search comparison is normalized.

## Upgrade Path: Spanish Phonetic Normalization

For apps that need phonetic equivalence (s=z=c suave, v=b, ll=y, silent h), layer a normalization function on top:

```sql
-- Conceptual pattern (NOT implemented in boilerplate)
CREATE OR REPLACE FUNCTION public.normalize_spanish_phonetic(text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
AS $$
  SELECT regexp_replace(
    regexp_replace(
      regexp_replace(
        public.immutable_unaccent($1),
        '(ce|ci)', 'se', 'gi'),  -- ce/ci → se/si
      'z', 's', 'gi'),           -- z → s
    'v', 'b', 'gi')              -- v → b
$$;
```

This is locale-specific (Spanish Latin American) and produces false positives ("casa" = "caza"). Only implement when the app explicitly targets Spanish-speaking markets and phonetic matching is a requirement.

## Rules

- **Always use `immutable_unaccent()` wrapper** for index expressions (never raw `unaccent()`)
- **Pre-compute search term** into a variable (one call, not per-row)
- **Functional GIN indexes required** when using unaccent with pg_trgm (raw-column indexes won't match)
- **Default for all search RPCs** in the boilerplate: every new ILIKE search should use `immutable_unaccent()` on both column and search term
- **Don't unaccent controlled values** (enum columns, action codes) unless they contain user-generated text
- See also: `count-strategies` for UNION split COUNT with unaccent
- See also: `query-anti-patterns` for uuid::text ILIKE and multi-table ILIKE OR
- See also: `search-progressive-upgrade` for search tier decisions (ILIKE → pg_trgm → tsvector)
