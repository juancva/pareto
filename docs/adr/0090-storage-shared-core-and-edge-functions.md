# Avatars upload straight to a public bucket; other files go through Edge Functions

An avatar is one small image per user, so the browser uploads it directly to a public bucket, where storage policies limit each user to their own folder. Other files go through Edge Functions with signed URLs and a rate limit per user, and the database row is created before the URL: a failure leaves an unconfirmed row that a scheduled job retires, not a URL with no record. Both paths share the core in `packages/storage`, so a fix in one reaches the other.
