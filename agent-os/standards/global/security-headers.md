# Security Headers

Set HTTP security headers on every response. Defense-in-depth against XSS, clickjacking, and data sniffing.

## Required Headers

| Header | Value | Why |
|--------|-------|-----|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Force HTTPS (2 years) |
| `X-Frame-Options` | `SAMEORIGIN` | Prevent clickjacking |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME-type sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limit referrer info on cross-origin |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(self)` | Disable by default |

## Vercel Configuration (vercel.json)

```json
{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "Strict-Transport-Security", "value": "max-age=63072000; includeSubDomains; preload" },
        { "key": "X-Frame-Options", "value": "SAMEORIGIN" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=(), payment=(self)" }
      ]
    }
  ]
}
```

## CSP (Content-Security-Policy)

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';
  img-src 'self' blob: data: https://*.supabase.co;
  font-src 'self';
  connect-src 'self' https://*.supabase.co wss://*.supabase.co;
  frame-ancestors 'self';
  form-action 'self';
  base-uri 'self';
  object-src 'none';
```

- Allow Supabase domains in `connect-src` (REST API + Realtime WebSocket)
- `'unsafe-inline'` for styles only if CSS-in-JS or Tailwind requires it
- Never use `'unsafe-eval'` in `script-src`

## Local Development (Supabase)

Local Supabase (`http://127.0.0.1:54321`) requires **two** CSP entries in `connect-src`:

| Scheme | Purpose | Without it |
|--------|---------|-----------|
| `http://127.0.0.1:54321` | REST API, Auth, Storage | API calls fail silently |
| `ws://127.0.0.1:54321` | Realtime WebSocket | `CHANNEL_ERROR`, subscriptions never connect |

HTTP and WebSocket are **distinct CSP schemes**: `http://` does NOT cover `ws://`. Production `wss://*.supabase.co` is already covered by the base CSP; this only affects local dev where the URL is an IP literal.

```typescript
// next.config.ts — correct pattern
if (supabaseUrl && !supabaseUrl.includes(".supabase.co")) {
  connectSrc.push(supabaseUrl);                          // http://127.0.0.1:54321
  connectSrc.push(supabaseUrl.replace(/^http/, "ws"));   // ws://127.0.0.1:54321
  imgSrc.push(supabaseUrl);
}
```

**Symptom without the fix:** Browser console shows `Connecting to 'ws://127.0.0.1:54321/realtime/v1/websocket...' violates Content Security Policy directive "connect-src ..."`. Supabase channel `.subscribe()` callback receives `CHANNEL_ERROR`.

## Permissions-Policy by App Type

```
# Default (most apps) — disable everything
camera=(), microphone=(), geolocation=(), payment=(self)

# Video calling — enable camera + mic
camera=(self), microphone=(self), geolocation=()

# Map app — enable geolocation only
camera=(), microphone=(), geolocation=(self)
```

## Testing

Run production URL through [securityheaders.com](https://securityheaders.com) after deployment. Target A+ grade.

## Rules

- **Set security headers on all routes** — use `vercel.json` or hosting config
- **Never use `unsafe-eval` in CSP** — blocks eval-based attacks
- **Never wildcard CSP** — `script-src *` defeats the purpose
- **HSTS with preload** — minimum `max-age=63072000`
- **Permissions-Policy deny-by-default** — only enable APIs the feature requires
- **Allow Supabase in CSP** — `connect-src` needs `.supabase.co` and `wss://` for Realtime
- **Test after every deploy** — securityheaders.com + browser DevTools console
- See also: `security-first` for input validation and auth patterns
- See also: `cookie-security` for auth token storage
