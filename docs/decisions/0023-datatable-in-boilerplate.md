---
status: accepted
date: 2026-03-25
---

# Include DataTable as boilerplate feature

## Context and Problem Statement

90%+ of target app types (admin dashboards, CRM, internal tools, e-commerce) need data tables. The project already uses TanStack Query, shadcn/ui Table primitive, and TypeScript strict mode. Should we include a reusable DataTable component in the boilerplate, or leave it for individual forks to implement?

## Decision

Include a generic, server-side-ready DataTable component (`components/data-table/`) using `@tanstack/react-table`. Ships with pagination, sorting, filtering, row selection, column visibility, loading skeleton, and empty state. All features opt-in via props.

## Decision Drivers

- 90%+ cross-app-type coverage (internal tools, admin, CRM, marketplace, fintech all need tables)
- Every fork rebuilding the same TanStack Table boilerplate wastes effort
- shadcn/ui Pagination uses `<a>` tags (SPA-incompatible); the DataTable provides proper `<button>` pagination
- Server-side pagination/sorting/filtering are common requirements that need careful API design

## Considered Alternatives

- **Leave to forks:** Each fork implements their own. Rejected: too high duplication, inconsistent patterns.
- **Use shadcn/ui DataTable example directly:** Good starting point but lacks server-side support and is not a reusable component.

## Consequences

### Positive

- Zero-config data tables for every fork
- Consistent server-side pagination/sorting/filtering API across projects
- Demo page serves as living documentation

### Negative

- Adds `@tanstack/react-table` as a dependency (~45KB gzipped)
- Opinionated API (column visibility toggle, global filter pattern)

## Not Included (intentionally)

Faceted filters, column resize/reorder, virtualization, CSV export. These are fork-specific and add complexity without universal value.
