# References for Legal Pages Editor

## Reference Implementations

### update_brand_settings RPC

- **Location:** `supabase/migrations/20260405201547_brand_settings.sql`
- **Relevance:** Same SECURITY DEFINER pattern for admin-only mutations
- **Key patterns:** Auth check, admin check, org check, REVOKE PUBLIC + GRANT authenticated

### Admin Settings Tabs

- **Location:** `components/admin/admin-settings-tabs.tsx`
- **Relevance:** Existing tab structure to extend with "Legal" tab
- **Key patterns:** nuqs URL state, ADMIN_SETTINGS_TABS array, TabsContent with Card sections

### Core Tables Migration

- **Location:** `supabase/migrations/20260315031949_core_tables.sql`
- **Relevance:** `update_updated_at()` trigger function to reuse (not recreate)

## External References

### Minimal Tiptap

- **Registry:** shadcn-compatible, install via CLI
- **Docs:** Resolve via Context7 MCP before implementation
- **SSR gotcha:** Must use `next/dynamic` with `ssr: false`

### DOMPurify (isomorphic-dompurify)

- **Purpose:** Sanitize user-authored HTML before rendering (XSS prevention)
- **Pattern:** Utility function `sanitizeHtml()` in `lib/sanitize-html.ts`

## Medprosshare/Serif Knowledge

- To be extracted during Task 20C pre-step (search both codebases for tiptap implementations, gotchas, and workarounds)
