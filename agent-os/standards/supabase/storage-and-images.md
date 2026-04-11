# Storage & Images

Minimum 2 buckets: one public, one private. Default file limit: 10MB.

## Two-Layer Image Optimization

1. **Client-side on upload:** Compress to WebP using `browser-image-compression`
2. **Server-side on serve:** Transform via Supabase Image Transformations (Pro Plan+ only, auto-WebP)

```ts
// Layer 1: Client-side compression before upload
import imageCompression from "browser-image-compression";
const compressed = await imageCompression(file, {
  maxSizeMB: 1,
  maxWidthOrHeight: 1920,
  fileType: "image/webp",
});

// Layer 2: Server-side transform on display (never serve raw uploads in lists)
const url = supabase.storage.from("public-assets").getPublicUrl("image.webp", {
  transform: { width: 400, height: 300, resize: "cover" },
});
```

Image Transformations are Pro Plan+ only and not available in local dev by default. Client-side compression (Layer 1) works everywhere and should always be applied.

## Size Tiers

| Context             | Dimensions | Quality |
| ------------------- | ---------- | ------- |
| Card thumbnail      | 400x300    | 80      |
| List avatar         | 48x48      | 80      |
| Detail page hero    | 800x600    | 90      |
| Original (download) | full       | 100     |

## Upload Patterns

- Validate file type **server-side** (not just client MIME check)
- Sanitize filenames before upload (remove special chars, spaces to hyphens)
- Store `File` objects in global store (Zustand keyed by UUID), not React form state
- Store `file_name` and `file_size` in the DB record, never parse from storage URL

### Upload Method Decision Tree

| Method                       | When to use                                                    | Dependency                         |
| ---------------------------- | -------------------------------------------------------------- | ---------------------------------- |
| Standard upload (`upload()`) | Files <= 6MB, reliable network                                 | `@supabase/supabase-js` (built-in) |
| Resumable upload (TUS)       | Files > 6MB, unreliable networks (mobile)                      | `tus-js-client` (external)         |
| Signed upload URL            | Delegated uploads (client uploads without Supabase auth token) | `@supabase/supabase-js` (built-in) |
| S3 multipart                 | Server-side batch processing                                   | `@aws-sdk/client-s3` (external)    |

### CDN Stale Content

Public bucket files served via CDN may be cached. When updating files at the same path:

- Prefer **path rotation** (new path per version) over upsert for public buckets
- Upsert works for private buckets (signed URLs are unique per request)
- If you must upsert a public file, CDN may serve stale content until TTL expires

## Bucket Strategy

### Naming and Organization

- Bucket names: `kebab-case`, descriptive (e.g., `user-documents`, `avatars`, `exports`)
- Minimum two buckets: **public** (brand assets, app-assets) and **private** (avatars, user documents, exports)
- One bucket per access pattern, not per entity type

### Bucket Configuration

| Setting              | SQL type        | SDK type         | Example                                        |
| -------------------- | --------------- | ---------------- | ---------------------------------------------- |
| `file_size_limit`    | integer (bytes) | string (`'5mb'`) | SQL: `5242880`, SDK: `'5mb'`                   |
| `allowed_mime_types` | text array      | string array     | `{'image/jpeg','image/png','image/webp'}`      |
| `public`             | boolean         | boolean          | `true` for CDN-served, `false` for signed URLs |

### Public vs Private Behavior

| Behavior         | Public bucket                      | Private bucket                               |
| ---------------- | ---------------------------------- | -------------------------------------------- |
| Read access      | CDN URL, no auth needed            | Signed URL required (time-limited)           |
| CDN caching      | Yes (stale content risk on upsert) | No (each signed URL is unique)               |
| `getPublicUrl()` | Works                              | Returns URL but 400 on access                |
| Image transforms | Via public URL params              | Via signed URL `transform` option            |
| Use for          | Brand assets, logos, public media  | Avatars, user docs, exports, private uploads |

### SQL Migration Pattern

Version-control bucket creation in migrations:

```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'user-documents',
  'user-documents',
  false,
  10485760,  -- 10MB in bytes
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;
```

### Local Dev Seeding

Use `config.toml` for bucket seeding in local dev:

```toml
[storage.buckets.avatars]
public = true
file_size_limit = "5MB"
allowed_mime_types = ["image/*"]

[storage.buckets.user-documents]
public = false
file_size_limit = "10MB"
allowed_mime_types = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
```

### RLS Patterns for storage.objects

All storage RLS policies operate on the `storage.objects` table. Use 4-operation pattern per bucket:

```sql
-- SELECT: who can read files
CREATE POLICY "bucket_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'user-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- INSERT: who can upload files
CREATE POLICY "bucket_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'user-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- UPDATE: who can overwrite files (required for upsert)
CREATE POLICY "bucket_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'user-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- DELETE: who can remove files
CREATE POLICY "bucket_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'user-documents' AND (storage.foldername(name))[1] = auth.uid()::text);
```

**INSERT/UPDATE parity applies to storage policies too.** If INSERT requires path-based ownership, UPDATE must enforce the same check.

**Upsert requires 3 policies:** INSERT + SELECT + UPDATE. Without all three, upsert silently fails.

### Storage Helper Functions

| Function                   | Returns                       | Example                                                 |
| -------------------------- | ----------------------------- | ------------------------------------------------------- |
| `storage.foldername(name)` | text array of folder segments | `storage.foldername('abc/avatar.webp')` = `{'abc'}`     |
| `storage.filename(name)`   | file name without path        | `storage.filename('abc/avatar.webp')` = `'avatar.webp'` |
| `storage.extension(name)`  | file extension                | `storage.extension('avatar.webp')` = `'webp'`           |

## Private Buckets & Signed URLs

### Read Access (Signed Download URLs)

Private bucket files require signed URLs for read access:

```ts
// Single file
const { data, error } = await supabase.storage
  .from("user-documents")
  .createSignedUrl("user-id/report.pdf", 600); // expires in 600 seconds

// With image transforms embedded in signed URL
const { data } = await supabase.storage
  .from("user-documents")
  .createSignedUrl("user-id/photo.jpg", 600, {
    transform: { width: 200, height: 200, resize: "cover" },
  });

// Batch: multiple files at once (galleries, file lists)
const { data } = await supabase.storage
  .from("user-documents")
  .createSignedUrls(["path/file1.pdf", "path/file2.pdf"], 600);
```

### Expiry Guidance

| Use case                             | Recommended expiry         | Max            |
| ------------------------------------ | -------------------------- | -------------- |
| Inline display (avatars, thumbnails) | 300-600s (5-10 min)        | —              |
| Download links in UI                 | 600-3600s (10 min to 1 hr) | —              |
| Shared links (email, external)       | 3600-86400s (1-24 hr)      | 86400s (24 hr) |

Always use the shortest viable expiry. Shorter = smaller attack window if URL leaks.

### Write Access (Signed Upload URLs)

For delegated uploads where the client uploads without a Supabase auth token:

```ts
// Server Action or Route Handler: create the signed upload URL
const { data, error } = await supabase.storage
  .from("user-documents")
  .createSignedUploadUrl("user-id/report.pdf", { upsert: false });
// Returns: { signedUrl, token, path }
// Fixed 2-hour expiry (not configurable)

// Client: upload using the token
const { data: uploadData, error: uploadError } = await supabase.storage
  .from("user-documents")
  .uploadToSignedUrl("user-id/report.pdf", data.token, file, {
    contentType: file.type,
  });
```

**Next.js pattern:** Server Action creates the signed upload URL (validates auth + permissions), returns `{ token, path }` to the client. Client uploads directly to Storage using `uploadToSignedUrl()`.

**Gotcha:** The `upsert` option in `uploadToSignedUrl()` `fileOptions` is ignored. Upsert behavior is controlled at token-creation time via `createSignedUploadUrl({ upsert: true })`.

### Security

- Never log signed URLs (they grant access to private files)
- Transmit signed URLs over HTTPS only
- Use the shortest viable expiry for the use case
- Signed upload URLs have a fixed 2-hour validity, no configuration available
- Rotate or regenerate URLs rather than extending expiry

## Resumable Uploads (Large Files)

Use resumable uploads for files > 6MB or unreliable networks (mobile). This protocol uses TUS (open protocol for resumable uploads).

### Requirements

- **External dependency:** `tus-js-client` (NOT built into `@supabase/supabase-js`)
- **Chunk size:** Fixed at 6MB (`6 * 1024 * 1024`). Do NOT change this value.
- **Endpoint:** `https://{projectId}.supabase.co/storage/v1/upload/resumable` (direct storage hostname, NOT the generic Supabase URL)

### Basic Implementation

```ts
import * as tus from "tus-js-client";

const projectId = new URL(SUPABASE_URL).hostname.split(".")[0];

const upload = new tus.Upload(file, {
  endpoint: `https://${projectId}.supabase.co/storage/v1/upload/resumable`,
  retryDelays: [0, 3000, 5000, 10000, 20000],
  headers: {
    authorization: `Bearer ${session.access_token}`,
    "x-upsert": "true", // optional: last-writer-wins (requires INSERT + SELECT + UPDATE policies)
  },
  uploadDataDuringCreation: true,
  removeFingerprintOnSuccess: true,
  metadata: {
    bucketName: "user-documents",
    objectName: `${userId}/large-file.zip`,
    contentType: file.type,
    cacheControl: "3600",
  },
  chunkSize: 6 * 1024 * 1024, // fixed, do NOT change
  onError(error) {
    console.error("Upload failed:", error);
  },
  onProgress(bytesUploaded, bytesTotal) {
    const percentage = ((bytesUploaded / bytesTotal) * 100).toFixed(2);
    console.log(`${percentage}%`);
  },
  onSuccess() {
    console.log("Upload complete:", upload.url);
  },
});

// Check for previous incomplete uploads (resume support)
const previousUploads = await upload.findPreviousUploads();
if (previousUploads.length > 0) {
  upload.resumeFromPreviousUpload(previousUploads[0]);
}

upload.start();
```

### Resumable + Signed Upload URL (No Auth Token on Client)

For delegated resumable uploads where the client should not have a Supabase auth token:

```ts
// Server: create signed upload URL
const { data } = await supabase.storage
  .from("user-documents")
  .createSignedUploadUrl("user-id/large-file.zip");

// Client: use token instead of auth header
const upload = new tus.Upload(file, {
  endpoint: `https://${projectId}.supabase.co/storage/v1/upload/resumable`,
  headers: {
    "x-signature": data.token, // signed token replaces auth header
    // NO authorization header needed
  },
  // ... rest of config same as above
});
```

### Operational Notes

| Aspect          | Detail                                                                         |
| --------------- | ------------------------------------------------------------------------------ |
| Upload validity | 24 hours from creation, auto-cleanup after expiry                              |
| Concurrency     | One client per path at a time; 409 Conflict on concurrent uploads to same path |
| Chunk size      | Fixed at 6MB; smaller or larger values cause errors                            |
| Resume window   | Until upload completes or 24-hour expiry, whichever comes first                |
| RLS requirement | Same policies as standard upload (INSERT; add SELECT + UPDATE for upsert)      |

### Alternative: Uppy for Drag-and-Drop UI

For rich upload UIs with drag-and-drop, progress bars, and file previews:

```ts
import Uppy from "@uppy/core";
import Tus from "@uppy/tus";

const uppy = new Uppy().use(Tus, {
  endpoint: `https://${projectId}.supabase.co/storage/v1/upload/resumable`,
  headers: { authorization: `Bearer ${session.access_token}` },
  chunkSize: 6 * 1024 * 1024,
});
```

## React Native Uploads (Expo / Hermes)

### Critical Gotcha: supabase-js `.upload()` Does Not Work on React Native

`supabase.storage.from('bucket').upload(path, blob)` expects a web `File` or `Blob`. On Hermes (React Native runtime), passing `{ uri, name, type } as Blob` serializes as JSON text (the object literal), not file bytes. The uploaded file will be a small JSON document instead of the actual image.

**Correct pattern:** Use `fetch()` with `FormData` directly to the Storage REST API:

```ts
const formData = new FormData();
formData.append("", {
  uri: asset.uri,       // file:///path/to/image.jpg
  name: "avatar.jpg",
  type: "image/jpeg",
} as unknown as Blob);  // RN's fetch knows how to handle this shape

const response = await fetch(
  `${supabaseUrl}/storage/v1/object/${bucket}/${path}`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "x-upsert": "true",  // overwrite existing
    },
    body: formData,
  },
);
```

React Native's `fetch` implementation correctly serializes `{ uri, name, type }` objects in `FormData` as multipart file uploads. This is unique to RN; web `fetch` would reject this shape.

### expo-image-picker Integration

```ts
import * as ImagePicker from "expo-image-picker";

const result = await ImagePicker.launchImageLibraryAsync({
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.8,
});

if (!result.canceled && result.assets?.[0]) {
  const asset = result.assets[0];
  // asset.uri = file:///path, asset.mimeType, asset.fileSize
}
```

### Image Display on iOS (ATS)

iOS App Transport Security (ATS) blocks HTTP image loads. During local development with Supabase (`http://127.0.0.1:54321`):

- `expo-image` fails silently (no visible error, shows nothing)
- React Native `Image` with `onError` callback is more reliable for detecting failures
- Add `NSAllowsLocalNetworking: true` in `app.json` `expo.ios.infoPlist.NSAppTransportSecurity` (works in Dev Client builds; Expo Go uses its own Info.plist)

### Avatar Pattern (Stable Path + Version Bump)

For user avatars, use a stable path (`{userId}/avatar.{ext}`) with upsert instead of timestamped filenames. This prevents orphan growth in the bucket. The consumer bumps a local `avatarVersion` counter after save to force the image component to re-fetch from CDN without persisting a cache-buster to the database.

```tsx
const [avatarVersion, setAvatarVersion] = useState(0);
const [avatarLoadError, setAvatarLoadError] = useState(false);

// After successful upload + profile save:
setAvatarLoadError(false);
setAvatarVersion((v) => v + 1);

// Display with error fallback:
<Image
  key={avatarVersion}
  source={{ uri: avatarUrl, cache: "reload" }}
  style={{ width: 96, height: 96 }}
  resizeMode="cover"
  onError={() => setAvatarLoadError(true)}
/>
```

### Rules (React Native specific)

- **Never use `supabase.storage.upload()` on React Native** (serializes as JSON, not bytes)
- **Use `fetch()` + `FormData` to the Storage REST API** (RN's fetch handles `{ uri, name, type }` correctly)
- **Validate MIME type and file size client-side** before upload (expo-image-picker provides both)
- **Return storage path from upload, not full URL** (let the consumer resolve via `getPublicUrl()` or `createSignedUrl()`)
- **Use RN `Image` with `onError` over `expo-image`** for local dev (ATS silent failures)
- **Reset error state on profile refetch** (hot reload preserves React state; stale `avatarLoadError` shows fallback forever)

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
    return (
      <div className="bg-muted flex items-center justify-center" {...props}>
        <ImageIcon className="text-muted-foreground h-8 w-8" />
      </div>
    );
  }

  return <Image src={src} alt={alt} onError={() => setError(true)} {...props} />;
}
```

## Rules

- **next/image for all images** (auto-optimizes format, size, and lazy loading)
- **`priority` for above-the-fold** (hero images, first visible product)
- **Two-layer optimization** (compress on upload client-side + transform on serve via Supabase)
- **Blur placeholders** (generate blur hash on upload, show while loading)
- **Fallback on error** (show placeholder icon, never broken image icon)
- Store `File` objects in global store, not React form state
- **Private bucket reads require signed URLs with shortest viable expiry**
- **Resumable uploads require `tus-js-client` as explicit dependency** (not built into Supabase SDK)
- **Upsert via TUS requires 3 RLS policies** (INSERT + SELECT + UPDATE)
- **Never delete from `storage.objects` directly** (orphans S3 objects; use SDK `remove()` method)
- **INSERT/UPDATE parity on storage policies** (same ownership check on both operations)
- **Bucket creation in migrations** (version-controlled, not manual dashboard clicks)

Ref: https://supabase.com/docs/guides/storage
Ref: https://supabase.com/docs/guides/storage/uploads/resumable-uploads
Ref: https://supabase.com/docs/guides/storage/serving/image-transformations
