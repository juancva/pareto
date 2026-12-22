# ADR-0101: SECURITY DEFINER functions use an empty search_path

Accepted, 2026-05-23.

## Context

A `SECURITY DEFINER` function that searches `pg_temp` can be tricked: a user creates a temporary object with the
name the function expects.

## Decision

Every `SECURITY DEFINER` function in `public` declares `SET search_path = ''` and qualifies every name
(`public.profiles`, `auth.uid()`). To fix an old one use `ALTER FUNCTION ... SET search_path = ''`, which leaves
the body alone.

## Consequences

- A name without its schema fails when the function runs, not when it is created. Test the function.
