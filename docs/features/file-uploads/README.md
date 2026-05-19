---
TITLE: File Uploads (hub)
AI_CONTEXT: Load first when orienting to any file upload, storage, or asset management work in this template. Index of every upload sub-domain with links to the deep docs.
DEPENDENCIES:
  - ../../architecture/technical-inventory/edge-functions.md
  - ../../qa/testing-strategy.md
TECH:
  - supabase
  - nextjs
STATUS: not-implemented
---

# File Uploads

Hub doc for the file upload surface of this template. Each sub-domain has its own deep doc; this file is the entry index.

## User stories

- As an **end user**, I want to upload an avatar from my account settings, so my profile shows a photo without needing external hosting.
- As an **end user**, I want to attach one or more files to a record (e.g., a document to a profile entry), so related assets stay linked to the right data.
- As a **fork maintainer**, I want to configure Supabase Storage bucket names, access policies, and size limits via env vars or a single config file, so I can adapt the upload surface to my domain without touching core logic.
- As a **developer**, I want to associate an uploaded file to an entity via `file_associations`, so the relationship is enforced at the DB layer and deletes are safely blocked when a file is in use.
- As the **system**, I want to automatically detect and remove orphan files that were uploaded but never associated to a record, so storage costs do not grow unboundedly.

## Journey map: file upload (happy path)

```
+----------------+    +------------------+    +-------------------+    +------------------+
|  user picks    | -> |  client validates | -> |  request signed   | -> |  direct upload   |
|  file (input)  |    |  size + MIME type |    |  URL from Edge Fn |    |  to Supabase     |
+----------------+    +------------------+    +-------------------+    | Storage          |
                              |                                         +------------------+
                              | (fails: show                                    |
                              |  inline error)                                  v
                              |                                   +---------------------------+
                              |                                   |  insert row in `files`    |
                              |                                   |  + `file_associations`    |
                              |                                   +---------------------------+
                              |                                                 |
                              |                                                 v
                              |                                   +---------------------------+
                              |                                   |  realtime sync ->         |
                              |                                   |  UI shows file preview    |
                              |                                   +---------------------------+
```

Failure branches: size exceeds limit -> client error before request; MIME type rejected -> client error before request; RLS blocks storage PUT -> Edge Fn returns 403 with user-friendly message; Storage upload fails mid-transfer -> Edge Fn returns 500, client shows retry CTA; `file_associations` insert fails -> file row is marked orphan and queued for cleanup.

## Sub-domains

| Sub-domain | Status | Deep doc |
| ---------- | ------ | -------- |
| Storage buckets, policies, size limits | not-implemented | [`storage/`](./storage/) |
| File associations (entity linking) | not-implemented | [`associations/`](./associations/) |
| Auto-clean (orphan detection + cleanup jobs) | not-implemented | [`auto-clean/`](./auto-clean/) |

## Tests

File upload tests will follow the same three-tier strategy used across this template. Do not duplicate tier definitions here:
- Tier definitions, commands, and coverage matrix: [`../../qa/testing-strategy.md`](../../qa/testing-strategy.md).
- P0 candidates: RLS policy on the storage bucket (public vs authenticated reads), Edge Fn signature validation.
- P1 candidates: `file_associations` entity-linking logic, orphan detection query.
- Gap to track once implemented: upload-to-realtime round-trip has no E2E test (same gap class as the OAuth callback in auth).
