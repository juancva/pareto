# Storage Edge Functions Smoke Test

**Status:** ready to run against staging/preview Supabase project after deploy (not yet executed)
**Branch:** `refactor/deepen-storage`
**Migration:** `20260517163827_storage_entity_type_allowlist_in_rpc.sql`
**ADR:** [0090](../decisions/0090-storage-shared-core-and-edge-functions.md)

## Scope

End-to-end smoke for the three storage Edge Functions and the `entity_type` allowlist defense
introduced this PR. NOT executed locally because the local edge runtime mounts the main repo
path, not the worktree; running it would require restarting `supabase start` from the worktree
CWD. Defer to staging where EFs are actually deployed.

## Prereqs

- Supabase project URL + publishable key in env
- An authenticated admin user (any user with `app_role = 'admin'`)
- A real JWT obtained via the auth API (script below)

## Setup

```bash
export PROJECT_URL="https://YOUR-PROJECT.supabase.co"           # or http://127.0.0.1:54321
export PUB_KEY="sb_publishable_..."                              # from supabase status

JWT=$(curl -s -X POST "$PROJECT_URL/auth/v1/token?grant_type=password" \
  -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
  -d '{"email":"admin@test.com","password":"YOUR_PASSWORD"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

echo "JWT: ${JWT:0:20}..."
```

## Test 1: storage-create-upload-url

### 1a. Valid entityType (`documents` is in the allowlist)

```bash
curl -i -X POST "$PROJECT_URL/functions/v1/storage-create-upload-url" \
  -H "Authorization: Bearer $JWT" -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
  -d '{"bucket":"files","fileName":"test.pdf","mimeType":"application/pdf","fileSize":1024,"entityType":"documents"}'
```

**Expected:** HTTP 200, body `{"data":{"token":"...","path":"...","fileId":"..."},"error":null}`

### 1b. Invalid entityType (NOT in allowlist)

```bash
curl -i -X POST "$PROJECT_URL/functions/v1/storage-create-upload-url" \
  -H "Authorization: Bearer $JWT" -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
  -d '{"bucket":"files","fileName":"test.pdf","mimeType":"application/pdf","fileSize":1024,"entityType":"bogus_xyz"}'
```

**Expected:** HTTP 400, body contains `Invalid entity_type` (ERRCODE 22023 from the RPC, mapped by EF)

### 1c. NULL entityType (allowed for unlinked uploads)

```bash
curl -i -X POST "$PROJECT_URL/functions/v1/storage-create-upload-url" \
  -H "Authorization: Bearer $JWT" -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
  -d '{"bucket":"files","fileName":"test.pdf","mimeType":"application/pdf","fileSize":1024}'
```

**Expected:** HTTP 200 (NULL entityType is valid for `create_user_file`)

## Test 2: storage-confirm-file

After Test 1a, use the returned `fileId`:

```bash
FILE_ID="<file_id from Test 1a>"
ENTITY_ID="00000000-0000-0000-0000-000000000099"

# Valid confirm
curl -i -X POST "$PROJECT_URL/functions/v1/storage-confirm-file" \
  -H "Authorization: Bearer $JWT" -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
  -d "{\"fileId\":\"$FILE_ID\",\"entityType\":\"documents\",\"entityId\":\"$ENTITY_ID\"}"
```

**Expected:** HTTP 200, body `{"data":{"confirmed":true,"was_idempotent":false},"error":null}`

```bash
# Idempotency check (same entity again)
curl -i -X POST "$PROJECT_URL/functions/v1/storage-confirm-file" \
  -H "Authorization: Bearer $JWT" -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
  -d "{\"fileId\":\"$FILE_ID\",\"entityType\":\"documents\",\"entityId\":\"$ENTITY_ID\"}"
```

**Expected:** HTTP 200, body `{"data":{"confirmed":true,"was_idempotent":true},"error":null}`

```bash
# Invalid entityType (allowlist defense at confirm boundary)
curl -i -X POST "$PROJECT_URL/functions/v1/storage-confirm-file" \
  -H "Authorization: Bearer $JWT" -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
  -d "{\"fileId\":\"$FILE_ID\",\"entityType\":\"bogus_xyz\",\"entityId\":\"$ENTITY_ID\"}"
```

**Expected:** HTTP 400, body contains `Invalid entity_type`

## Test 3: storage-delete-file

```bash
curl -i -X POST "$PROJECT_URL/functions/v1/storage-delete-file" \
  -H "Authorization: Bearer $JWT" -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
  -d "{\"fileId\":\"$FILE_ID\"}"
```

**Expected:** HTTP 200, body `{"data":{"deleted":true,"bucket":"files","storage_path":"..."},"error":null}`

## Test 4: rate limit (20 req/min per user per operation)

```bash
for i in {1..25}; do
  curl -s -o /dev/null -w "Req $i: HTTP %{http_code}\n" \
    -X POST "$PROJECT_URL/functions/v1/storage-create-upload-url" \
    -H "Authorization: Bearer $JWT" -H "apikey: $PUB_KEY" -H "Content-Type: application/json" \
    -d '{"bucket":"files","fileName":"t.pdf","mimeType":"application/pdf","fileSize":1024,"entityType":"documents"}'
done
```

**Expected:** First 20 succeed (200), remaining return 429 with `Retry-After` header.

## DB verification queries

```sql
-- Confirmed file rows
SELECT id, entity_type, entity_id, is_confirmed, deleted_at, created_at
FROM public.user_files ORDER BY created_at DESC LIMIT 5;

-- Storage objects
SELECT name, bucket_id, (metadata->>'size')::int as bytes
FROM storage.objects WHERE bucket_id IN ('files','temp') ORDER BY created_at DESC LIMIT 5;

-- Allowlist helper sanity
SELECT public.is_valid_entity_type('documents'), public.is_valid_entity_type('bogus_xyz');
```
