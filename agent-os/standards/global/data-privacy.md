# Data Privacy & User Rights

Users own their data. Build for deletion, export, and transparency from day one.

> **Analogía:** Como un hotel — el huésped puede pedir ver qué datos tienes de él, pedir una copia, y pedir que los borres cuando se va. No importa si tu hotel está en Europa o no — es simplemente buena hospitalidad (y en muchos casos, la ley).

## Core Principles (GDPR-Inspired, Not Enterprise)

```
1. Collect only what you NEED (not "just in case")
2. Users can SEE their data (export/download)
3. Users can DELETE their data (right to be forgotten)
4. Don't keep data longer than necessary (retention)
5. Be transparent about what you collect (privacy policy)
```

## Account Deletion Flow

```
User clicks "Delete my account" →
  1. Confirm with password/2FA
  2. Export data first (optional, offer download)
  3. Soft-delete user record (deleted_at timestamp)
  4. Cascade soft-delete to user's content
  5. Anonymize audit logs (replace user_id with "deleted-user")
  6. After retention period (30-90 days): hard-delete PII
  7. Keep anonymized analytics (no PII)
```

```sql
-- RPC function for account deletion
CREATE OR REPLACE FUNCTION delete_my_account()
RETURNS void AS $$
BEGIN
  -- Soft-delete user's content
  UPDATE products SET deleted_at = now() WHERE seller_id = auth.uid();
  UPDATE orders SET deleted_at = now() WHERE buyer_id = auth.uid();

  -- Anonymize audit entries
  UPDATE audit_log SET user_id = null, user_email = 'deleted'
  WHERE user_id = auth.uid();

  -- Mark profile for deletion
  UPDATE profiles SET
    deleted_at = now(),
    email = 'deleted-' || auth.uid(),
    name = 'Deleted User'
  WHERE id = auth.uid();

  -- Supabase auth deletion (requires admin)
  -- Handle via Edge Function with service_role
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

## Data Export

```ts
// User can download all their data as JSON
// Endpoint: Edge Function or RPC

async function exportUserData(userId: string) {
  const [profile, products, orders, reviews] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).single(),
    supabase.from('products').select('*').eq('seller_id', userId),
    supabase.from('orders').select('*').eq('buyer_id', userId),
    supabase.from('reviews').select('*').eq('user_id', userId),
  ]);

  return {
    exported_at: new Date().toISOString(),
    profile: profile.data,
    products: products.data,
    orders: orders.data,
    reviews: reviews.data,
  };
}
```

## What NOT to Collect

| Don't collect | Unless |
|--------------|--------|
| Full address | Shipping is required |
| Phone number | 2FA or contact is required |
| Date of birth | Age verification is required |
| IP address logs | Security audit requires it (anonymize after 90 days) |
| Browsing history | Analytics requires it (aggregate, don't store per-user) |

## Retention Policies

| Data type | Keep for | Then |
|-----------|----------|------|
| Active user data | While account active | Soft-delete on account deletion |
| Soft-deleted data | 30-90 days | Hard-delete PII, keep anonymized analytics |
| Audit logs | 1 year | Anonymize user references |
| Payment records | 7 years | Legal requirement (tax/compliance) |
| Error logs with user context | 90 days | Auto-purge or anonymize |

## Cookie Consent (If Tracking)

```
Required consent for:
- Analytics cookies (Posthog, Mixpanel, GA)
- Marketing cookies (Facebook Pixel, ad trackers)

NOT required for:
- Essential cookies (auth session, CSRF tokens)
- Functional cookies (language preference, theme)
```

## Rules

- **Collect minimum data** — only what the feature actually needs
- **Build deletion from day one** — don't bolt it on later
- **Offer data export** — JSON download of all user data
- **Retention policy** — define how long you keep each type of data
- **Anonymize, don't delete analytics** — replace user_id with null, keep the event
- **Soft-delete first, hard-delete after retention** — see `soft-deletes` standard
- **Never log PII in error messages** — see `error-sanitization` standard
- **Cookie consent if tracking** — essential cookies don't need consent
- See also: `soft-deletes` for deletion patterns
- See also: `error-sanitization` for PII in logs
- See also: `global/logging-parameter-sanitizer` for the canonical `SENSITIVE_KEYS` list applied to every server log call
