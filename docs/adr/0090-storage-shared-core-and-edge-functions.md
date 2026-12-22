# ADR-0090: Uploads: one shared package and three Edge Functions

Accepted, 2026-05-17.

## Context

Avatar and file uploads were separate. Fixes learned on avatars never reached files, and the upload actions had
no rate limit.

## Decision

- `packages/storage` holds one core with two entry points, avatar and file, so a fix reaches both.
- Files go through `storage-create-upload-url`, `storage-confirm-file` and `storage-delete-file`. Each has its own
  limit per user, so a flood on one does not block the others. The RPCs behind them decide who may do what.
- The database row is created before the signed URL. If the second step fails, an unconfirmed row is left, which
  a job cleans up; the other order could leave a URL with no record.
- Avatars upload straight from the browser: one small public image per user, protected by storage policies.

## Consequences

- Image content is checked by its first bytes, but only in the browser. A fork with stricter needs must repeat
  the check on the server.
- `useWebWorker: false` in image compression is deliberate: the worker hangs inside a Radix dialog.
- Progress jumps from 0 to 100.
