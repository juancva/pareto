# SEO Basics: The Essentials for Public Pages

If users can find your pages via Google, these are non-negotiable.

> **Analogía:** Como la vitrina de una tienda — si nadie puede ver lo que vendes desde afuera (meta tags), nadie entra. SEO es la vitrina de tu app en Google.

## Meta Tags (Every Public Page)

```tsx
// Next.js App Router: app/products/[id]/page.tsx
export async function generateMetadata({ params }): Promise<Metadata> {
  const product = await getProduct(params.id);
  return {
    title: `${product.name} | MiApp`,
    description: product.description.slice(0, 160), // Max 160 chars
    openGraph: {
      title: product.name,
      description: product.description.slice(0, 160),
      images: [product.imageUrl],
    },
  };
}

// Layout-level defaults: app/layout.tsx
export const metadata: Metadata = {
  title: { default: 'MiApp', template: '%s | MiApp' },
  description: 'Default description',
};
```

## Sitemap & Robots

```ts
// Next.js: app/sitemap.ts
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getPublicProducts();
  return [
    { url: 'https://miapp.com', lastModified: new Date() },
    { url: 'https://miapp.com/products', lastModified: new Date() },
    ...products.map(p => ({
      url: `https://miapp.com/products/${p.slug}`,
      lastModified: p.updated_at,
    })),
  ];
}

// app/robots.ts
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/dashboard/' },
    sitemap: 'https://miapp.com/sitemap.xml',
  };
}
```

## Rules

- **Title:** unique per page, < 60 chars, most important keyword first
- **Description:** unique per page, < 160 chars, compelling (user clicks this in Google)
- **Open Graph:** at minimum `og:title`, `og:description`, `og:image` (for social shares)
- **Sitemap:** auto-generated from dynamic routes, submit to Google Search Console
- **robots.txt:** block authenticated areas (`/dashboard/`, `/admin/`)
- **Skip SEO** for fully authenticated apps (dashboards, admin panels) — no public pages = no SEO needed
- **SSR advantage:** Next.js App Router renders pages en el servidor por defecto — ideal para SEO sin configuración extra
