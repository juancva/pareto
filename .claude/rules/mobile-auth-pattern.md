---
paths: ["apps/mobile/**/auth*", "apps/mobile/**/login*", "apps/mobile/**/sign-up*", "apps/mobile/lib/auth*"]
---

# Mobile Auth Pattern

Mobile auth must follow platform-specific patterns: `@repo/db` client (not `@supabase/ssr`), no Server Actions, no `next/headers`, expo-secure-store session, PKCE OAuth flow, AppState token refresh. Full HOW: the `project-standards` skill (`mobile`).
