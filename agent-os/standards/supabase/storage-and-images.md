# Storage & Images

Minimum 2 buckets: one public, one private. Default file limit: 10MB.

## Two-Layer Image Optimization

1. **Client-side on upload:** Compress to WebP using `browser-image-compression`
2. **Server-side on serve:** Transform via Supabase Image Transformations

```ts
// Layer 1: Client-side compression before upload
import imageCompression from 'browser-image-compression';
const compressed = await imageCompression(file, {
  maxSizeMB: 1,
  maxWidthOrHeight: 1920,
  fileType: 'image/webp',
});

// Layer 2: Server-side transform on display (never serve raw uploads in lists)
const url = supabase.storage.from('public-assets')
  .getPublicUrl('image.webp', {
    transform: { width: 400, height: 300, resize: 'cover' }
  });
```

## Size Tiers

| Context | Dimensions | Quality |
|---------|------------|--------|
| Card thumbnail | 400x300 | 80 |
| List avatar | 48x48 | 80 |
| Detail page hero | 800x600 | 90 |
| Original (download) | full | 100 |

## Upload Patterns

- Validate file type **server-side** (not just client MIME check)
- Sanitize filenames before upload (remove special chars, spaces to hyphens)
- Store `File` objects in global store (Zustand keyed by UUID), not React form state
- Store `file_name` and `file_size` in the DB record — never parse from storage URL

## Lazy Loading & Fallbacks (Next.js)

```tsx
// Default: lazy-loaded with blur placeholder
<Image
  src={imageUrl}
  alt="Product photo"
  width={400}
  height={300}
  loading="lazy"
  placeholder="blur"
  blurDataURL={blurHash}   // Generate low-res placeholder on upload
/>

// Above-the-fold only: priority loading
<Image src={heroUrl} alt="Hero" width={1200} height={600} priority />
```

### Error Fallback

```tsx
function SafeImage({ src, alt, ...props }: ImageProps) {
  const [error, setError] = useState(false);

  if (error) {
    return <div className="bg-muted flex items-center justify-center" {...props}>
      <ImageIcon className="text-muted-foreground h-8 w-8" />
    </div>;
  }

  return <Image src={src} alt={alt} onError={() => setError(true)} {...props} />;
}
```

## Rules

- **next/image for all images** — auto-optimizes format, size, and lazy loading
- **`priority` for above-the-fold** — hero images, first visible product
- **Two-layer optimization** — compress on upload (client) + transform on serve (Supabase)
- **Blur placeholders** — generate blur hash on upload, show while loading
- **Fallback on error** — show placeholder icon, never broken image icon
- Store `File` objects in global store, not React form state

Ref: https://supabase.com/docs/guides/storage/serving/image-transformations
