# AI SEO / AEO / GEO Basics

Optimize content so AI answer engines (ChatGPT, Perplexity, Claude, Gemini) can extract, cite, and summarize it. This layer sits on top of traditional SEO (see `seo-basics`).

## Why AI Search Optimization Matters

AI systems answer questions by extracting structured facts from pages. Pages optimized for human readability often fail AI extraction. AEO (Answer Engine Optimization) and GEO (Generative Engine Optimization) close that gap.

## Content Structure: Answer-First

AI systems favor pages that answer the question immediately, then elaborate.

```
No: Wall-of-text intro before reaching the point
Yes: Lead with the answer, follow with context and evidence
```

Example: For "What is X?", the first paragraph should define X in one sentence, not introduce the article topic.

## Schema Markup (JSON-LD)

Priority schemas for AI citation. Inject via a dedicated `<SchemaMarkup>` component that uses the safe `<script type="application/ld+json">` pattern with pre-serialized server-side JSON (never unsanitized user input).

| Schema Type | Use for |
|-------------|---------|
| `FAQPage` | FAQ sections, help center articles |
| `HowTo` | Step-by-step guides |
| `Article` | Blog posts, tutorials |
| `Product` | Product pages with pricing |
| `Organization` | About pages, contact info |

```tsx
// components/schema-markup.tsx — safe server-side serialization only
type SchemaMarkupProps = { schema: Record<string, unknown> }
export function SchemaMarkup({ schema }: SchemaMarkupProps) {
  // schema must be a trusted server-constructed object, never user input
  return (
    <script
      type="application/ld+json"
      // nosemgrep: react-dangerouslysetinnerhtml -- schema is server-constructed, not user input
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  )
}
```

Security note: never pass user-generated text directly into schema objects. Sanitize all string values with a server-side allowlist before serialization.

## `llms.txt` File

Place at `public/llms.txt` (served at `https://yourdomain.com/llms.txt`). Tells AI crawlers which pages are most useful for generating responses about your product.

```
# Pareto Boilerplate

Pareto is a Next.js + Supabase starter template.

## Documentation
- /docs: Full documentation
- /docs/quickstart: Getting started guide

## Key pages
- /: Marketing homepage
- /pricing: Pricing and feature comparison
```

Reference: https://llmstxt.org

## `robots.ts`: Allow AI Crawlers

```ts
// app/robots.ts
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      { userAgent: 'GPTBot', allow: '/' },
      { userAgent: 'PerplexityBot', allow: '/' },
      { userAgent: 'ClaudeBot', allow: '/' },
      { userAgent: 'ChatGPT-User', allow: '/' },
      { userAgent: 'Googlebot-Extended', allow: '/' },
    ],
    sitemap: `${process.env.NEXT_PUBLIC_SITE_URL}/sitemap.xml`,
  }
}
```

## Content Patterns for AI Citation

- **Statistics with sources:** "X% of users..." + cite the source inline
- **Expert attribution:** Named authors with credentials increase citation probability
- **Definition paragraphs:** One-sentence definitions at the start of each concept section
- **Comparison tables:** AI systems extract tables well; prefer tables over prose for comparisons
- **FAQ sections:** Highest citation rate for question-based AI queries

## Relationship to Traditional SEO

`seo-basics` covers: meta tags, `generateMetadata`, sitemap.ts, canonical URLs, heading hierarchy, OG tags, alt text.

This standard adds the AI-specific layer on top. Both are required for full coverage.

Foundation: `frontend/mandatory-page-metadata` enforces that every `page.tsx` exports `title + description + openGraph`; AI engines rely on the same metadata block they consume.

## Rules

- Answer-first paragraph structure is mandatory for all long-form content pages
- `llms.txt` at site root for any public-facing app
- AI crawlers must not be blocked in `robots.ts`
- FAQPage schema on every FAQ or help article
- Schema objects must be server-constructed from trusted data; never serialize user input directly
- Statistics must cite sources inline (no unsourced "studies show" claims)
