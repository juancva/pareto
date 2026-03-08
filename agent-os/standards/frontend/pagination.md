# Pagination

Server-side pagination by default.
Infinite scroll only for feeds, timelines, or chat.

## Decision Guide

| Feature type | Pattern | Why |
|-------------|---------|-----|
| Data tables, admin lists | Pagination | User needs to jump to specific pages |
| Search results | Pagination | User expects page numbers, total count |
| Chat messages, activity feed | Infinite scroll | Natural continuous reading |
| Image gallery, timeline | Infinite scroll | Browse without interruption |

## Rules

- Default page size: 20 (configurable)
- Always return `total_count` for page navigation
- Never use `.limit(10000)` as a workaround
- Infinite scroll: use Supabase Infinite Query Hook
- AI agent should recommend infinite scroll vs pagination based on feature
- Page number in URL searchParams for shareability — see `state-management` for URL state patterns

Ref: https://supabase.com/ui/docs/infinite-query-hook
