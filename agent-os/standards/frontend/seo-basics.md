# SEO Basics: Pareto Checklist for Public Pages

The 8 items that cover ~80% of SEO impact. No over-engineering.

> **Analogia:** Como la vitrina de una tienda: si nadie puede ver lo que vendes desde afuera (meta tags), nadie entra. SEO es la vitrina de tu app en Google.

> **Skip entirely** for internal/admin apps (no public pages = no SEO needed).

## Critical (P1: should-fix if missing)

### 1. Title

Unique per page, <60 chars, primary keyword first.

```tsx
// Next.js App Router: app/products/[id]/page.tsx
export async function generateMetadata({ params }): Promise<Metadata> {
  const product = await getProduct(params.id);
  return {
    title: product.name, // template in layout adds " | AppName"
    description: product.description.slice(0, 160),
  };
}

// Layout-level defaults: app/layout.tsx
export const metadata: Metadata = {
  title: { default: "AppName", template: "%s | AppName" },
  description: "Default description for the app",
};
```

### 2. Meta Description

Unique per page, <160 chars, compelling (users click this in Google SERP).

### 3. Heading Hierarchy

- Exactly one `<h1>` per page
- No gaps: h1 > h2 > h3 (never h1 > h3)
- `<h1>` should match or closely relate to `<title>`

### 4. Image Alt Text

- All `<img>` and `next/image` have descriptive `alt`
- Empty `alt=""` only for purely decorative images
- No "image of..." prefix (screen readers already announce it as an image)

## High (P1: should-fix on indexed pages)

### 5. Canonical URL

Self-referencing canonical on every public page. Prevents duplicate content penalty from query params, trailing slashes, www/non-www.

```tsx
// In generateMetadata or static metadata export
export const metadata: Metadata = {
  alternates: {
    canonical: "/products/widget",
  },
};
```

### 6. Open Graph Tags

Minimum: og:title, og:description, og:image. Recommended image size: 1200x630px.

```tsx
export const metadata: Metadata = {
  openGraph: {
    title: "Product Name",
    description: "Product description",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
  },
};
```

Test with: https://developers.facebook.com/tools/debug/

### 7. robots.txt + sitemap.xml

robots.txt exists at root, references sitemap. Sitemap lists all public pages with lastModified. Block authenticated areas.

```ts
// app/robots.ts
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard/", "/admin/", "/account/"] },
    sitemap: "https://myapp.com/sitemap.xml",
  };
}

// app/sitemap.ts
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getPublicProducts();
  return [
    { url: "https://myapp.com", lastModified: new Date() },
    ...products.map((p) => ({
      url: `https://myapp.com/products/${p.slug}`,
      lastModified: p.updated_at,
    })),
  ];
}
```

Submit sitemap to Google Search Console after deploy.

## Medium (P2: nice-to-have)

### 8. JSON-LD Structured Data

WebSite schema on homepage (enables sitelinks search box). Article schema on blog/content pages (enables rich results).

```tsx
// app/layout.tsx or app/page.tsx
const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "AppName",
  url: "https://myapp.com",
};

// In the component JSX
<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
/>;
```

```tsx
// Blog post page
const articleJsonLd = {
  "@context": "https://schema.org",
  "@type": "Article",
  headline: post.title,
  datePublished: post.created_at,
  dateModified: post.updated_at,
  author: { "@type": "Person", name: post.author },
};
```

## What is NOT in This Standard

Excluded by design (beyond Pareto scope):

- hreflang / international SEO
- E-E-A-T signals
- Redirect chain optimization
- Core Web Vitals (covered by `/web-qa` and `/performance-review`)
- Advanced schema types beyond WebSite/Article
- Page speed optimization (covered by `/performance-review`)

## Rules Summary

| Rule        | Value                                   |
| ----------- | --------------------------------------- |
| Title       | Unique, <60 chars, keyword first        |
| Description | Unique, <160 chars, compelling          |
| h1          | Exactly one per page, no heading gaps   |
| Image alt   | Descriptive on all images               |
| Canonical   | Self-referencing on every public page   |
| OG tags     | title + description + image (1200x630)  |
| robots.txt  | Block private areas, reference sitemap  |
| JSON-LD     | WebSite on homepage, Article on content |
| Admin apps  | Skip SEO entirely                       |

## Review Integration

- `/seo-review`: dedicated Pareto SEO audit (auto-invoked by /full-review)
- `/frontend-review`: includes SEO as HIGH priority for public pages
- `/web-qa`: Lighthouse SEO score (quantitative)
- Enforcement: `frontend/mandatory-page-metadata` requires every `page.tsx` to export `metadata`; CI grep gate complements this checklist
