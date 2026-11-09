# Architecture Pattern Findings — 2026-05-19

## Critical

None.

## Should-fix

None.

## Nice-to-have

| # | FILE:LINE | Category | Description | Bucket |
|---|---|---|---|---|
| NH-1 | `components/auth/*.tsx:27,39,72,80` etc. | URL state split undocumented | 4 auth components use `useSearchParams` for read-once redirect params. nuqs used everywhere else. The split is CORRECT but undocumented. Should add 1-line rule to entity-hook-ssot or url-state-management standard: "nuqs for stateful filters; useSearchParams for read-once auth params" | C |
| NH-2 | `app/(app)/admin/settings/page.tsx:13` | Server Component RPC bypass | Calls `supabase.rpc("get_all_legal_pages")` directly (different RPC than public useLegalPages — admin scope). Exempt per entity-hook-ssot.md rules. No action needed; flagging for audit completeness. | D |

## Layer Compliance Summary

| Check | Status | Violations |
|---|---|---|
| Entity-hook SSoT (ADR-0088) | PASS | 0 |
| Backend layer hierarchy (ADR-0062) | PASS | 0 |
| Webhook placement | PASS | 0 (no webhooks in app/api/) |
| Cross-platform parity (ADR-0089) | PASS | 0 |
| Cross-app imports | PASS | 0 |
| URL state (nuqs adoption) | PASS with note | 4 read-once auth params use useSearchParams (correct) |
| Terminology drift (GLOSSARY.md) | PASS | 0 |
| packages/hooks export completeness | PASS | 11/11 exported |
| Mobile shared package consumption | PASS | 6/6 @pareto/* consumed |

**Architecture FULLY COMPLIANT.**
