---
TITLE: Storage Deepening Smoke Test
AI_CONTEXT: Manual smoke test steps to verify after merging refactor/deepen-storage into dev.
TECH: [supabase, nextjs]
---

# Storage Deepening Smoke Test

Branch: `refactor/deepen-storage`
Date: 2026-05-17
Related ADR: ADR-0090 (pending write in Task 9)

## Prerequisites

- Local Supabase running (`pnpm supabase:start`)
- Web dev server running (`pnpm dev`)
- At least one non-admin user exists in the system

---

## 1. Avatar Dialog upload (critical — regression guard for L1-L7 lessons)

Tests that the avatar upload via Radix Dialog still works after moving logic to `@pareto/storage`.

| Step | Action | Expected |
|------|--------|----------|
| 1 | Login as admin user | Admin dashboard visible |
| 2 | Go to `/admin/users` | User list renders |
| 3 | Click any user row | User detail panel opens |
| 4 | Click "Edit" button | Edit dialog opens (Radix Dialog portal) |
| 5 | Click the avatar area / upload button | File picker opens |
| 6 | Select a JPEG or PNG image (< 5MB) | Upload starts immediately |
| 7 | Watch for "Uploading..." spinner | Spinner appears briefly, then disappears (not infinite) |
| 8 | Close and reopen the user detail | New avatar visible with updated timestamp in URL |

Pass criteria:
- No "Uploading..." infinite state (L1: useWebWorker:false)
- New avatar loads within 60 seconds (L2: cacheControl 60s)
- Any storage error shows a user-friendly message, not raw SDK text (L3)
- Upload completes within 30 seconds (L4: timeout safety net)
- File picker does NOT allow non-image files (L5: magic-byte validation — browser enforces MIME first, server blocks unexpected bytes)

---

## 2. Edge Function auth guard

Tests that the three new Edge Functions reject unauthenticated requests.

```bash
# Replace SUPABASE_URL with your local URL (http://127.0.0.1:54321)
SUPABASE_URL="http://127.0.0.1:54321"

# 2a. storage-create-upload-url — missing auth -> 401
curl -X POST "$SUPABASE_URL/functions/v1/storage-create-upload-url" \
  -H "Content-Type: application/json" \
  -d '{"bucket":"files","fileName":"test.pdf","mimeType":"application/pdf","fileSize":1024}' \
  | jq .
# Expected: {"data":null,"error":{"code":"unauthorized","message":"..."}} with HTTP 401

# 2b. storage-confirm-file — missing auth -> 401
curl -X POST "$SUPABASE_URL/functions/v1/storage-confirm-file" \
  -H "Content-Type: application/json" \
  -d '{"fileId":"11111111-2222-3333-4444-555555555555","entityType":"documents","entityId":"11111111-2222-3333-4444-555555555555"}' \
  | jq .
# Expected: {"data":null,"error":{"code":"unauthorized","message":"..."}} with HTTP 401

# 2c. storage-delete-file — missing auth -> 401
curl -X POST "$SUPABASE_URL/functions/v1/storage-delete-file" \
  -H "Content-Type: application/json" \
  -d '{"fileId":"11111111-2222-3333-4444-555555555555"}' \
  | jq .
# Expected: {"data":null,"error":{"code":"unauthorized","message":"..."}} with HTTP 401
```

---

## 3. Edge Function input validation

```bash
# Get an auth token first (login via browser, copy from DevTools > Application > Local Storage > supabase.auth.token > access_token)
TOKEN="<paste access token here>"
SUPABASE_URL="http://127.0.0.1:54321"

# 3a. Invalid bucket -> 400
curl -X POST "$SUPABASE_URL/functions/v1/storage-create-upload-url" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"bucket":"evil-bucket","fileName":"test.pdf","mimeType":"application/pdf","fileSize":1024}' \
  | jq .
# Expected: {"data":null,"error":{"code":"invalid_bucket","message":"..."}} with HTTP 400

# 3b. Invalid MIME type -> 400
curl -X POST "$SUPABASE_URL/functions/v1/storage-create-upload-url" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"bucket":"files","fileName":"bad.exe","mimeType":"application/x-msdownload","fileSize":1024}' \
  | jq .
# Expected: {"data":null,"error":{"code":"invalid_mime","message":"..."}} with HTTP 400
```

---

## 4. Rate limit test

```bash
TOKEN="<paste access token here>"
SUPABASE_URL="http://127.0.0.1:54321"

# Send 21 rapid requests to storage-create-upload-url (limit is 20/min per user)
for i in $(seq 1 21); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    -X POST "$SUPABASE_URL/functions/v1/storage-create-upload-url" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d '{"bucket":"files","fileName":"test.pdf","mimeType":"application/pdf","fileSize":1024}'
done
# Expected: first 20 = 200 or 400 (validation), 21st = 429
```

---

## 5. useFileUpload hook happy path

From a browser console on any page (or a test route):

```js
// Paste into browser console while logged in
const { uploadFile } = await import('/packages/storage/src/index.ts') // only works in dev
// OR use the hook directly from a test page if one exists
```

If no test page exists, this step can be deferred to the first real consumer of `uploadFile`.

---

## Notes

- Cold-start latency for Edge Functions is ~200-500ms (acceptable for upload flow, which already has file picker + compression latency).
- Storage cleanup after soft-delete is intentionally best-effort: if `storage.remove` fails post-RPC, the file row is already soft-deleted (invisible to user) and a future janitor cron can retry.
- The `files` bucket must exist. Verify: `supabase/migrations/` should have a migration creating it. If missing, add one (L7 check).
