---
TITLE: Image CDN
AI_CONTEXT: Load when setting up image optimization or CDN transforms.
DEPENDENCIES: []
TECH:
  - supabase
  - nextjs
STATUS: not-implemented
---

# Image CDN

Not implemented yet. Document here when image optimization pipeline is configured.

## What to Document

- Provider: Supabase Image Transformations (Pro plan) / imgix / Cloudinary (TBD)
- Transform URL pattern: width, height, resize, quality, format
- CDN caching strategy: cache headers, edge locations
- Thumbnail presets per context (avatar: 64px, card: 400px, detail: 1200px)
- Fallback for missing or broken images
- Cost considerations per transform

## Related Standards

- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
