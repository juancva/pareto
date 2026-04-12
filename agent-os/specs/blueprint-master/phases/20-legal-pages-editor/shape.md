# Legal Pages Editor — Shaping Notes

## Scope

Admin-editable Terms of Service and Privacy Policy pages. Admins use a WYSIWYG editor in Settings > Legal tab; public users see rendered pages at `/terms` and `/privacy`.

## Decisions

- **New table `legal_pages`** over `app_settings`: HTML content is 10-50KB, needs audit trail, will grow to support effective_date/versioning
- **Minimal Tiptap** (shadcn registry): lightweight, shadcn-compatible, toolbar for legal text (headings, bold, italic, links, lists, blockquotes)
- **DOMPurify** (`isomorphic-dompurify`): XSS prevention for user-authored HTML rendering
- **Dynamic `[slug]` routing** at `/legal/[slug]` with redirect aliases `/terms` and `/privacy`
- **RichTextEditor**: reusable component with `toolbarConfig` prop for fork customization
- **HtmlRenderer**: reusable component that sanitizes + renders HTML with prose typography
- **SECURITY DEFINER RPCs**: same pattern as `update_brand_settings` for admin-only mutations
- **RLS**: SELECT only (published + not deleted) for anon/authenticated; mutations via RPCs

## Context

- **Visuals:** Box drawing mockup approved in conversation
- **References:** `update_brand_settings` RPC pattern, `admin-settings-tabs.tsx` tab pattern
- **Product alignment:** Roadmap item P2 (Terms/Privacy/Legal pages), common SaaS requirement
