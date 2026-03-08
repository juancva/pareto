# Database Connection Pooling

Supabase has connection limits. Without pooling rules, your app crashes under load.

## Connection Types

| Type | URL | Use for |
|------|-----|---------|
| Direct | `db.xxx.supabase.co:5432` | Migrations, one-time scripts only |
| Pooler (Transaction) | `pooler URL + port 6543` | App queries, RPC calls, Edge Functions |
| Pooler (Session) | `pooler URL + port 5432` | LISTEN/NOTIFY |

## Direct DB Access: Keep Pool Small

```ts
// For server-side direct DB access (migrations, scripts)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL, // direct URL
  max: 5, // keep small — you're sharing with other services
});
```

## Edge Functions: Always Close Connections

```ts
// If using raw SQL (pg) in Edge Functions:
const client = new Client(process.env.DATABASE_URL);
await client.connect();
try {
  await client.query('SELECT ...');
} finally {
  await client.end(); // ALWAYS close — Edge Functions are ephemeral
}
```

## Rules

- **Supabase JS client** (RPC, queries) → uses REST API, pooling handled automatically
- **Direct DB access** (raw SQL, migrations) → use direct connection string, limit pool size to 5
- **Edge Functions** → always close connections in `finally` block — ephemeral runtime leaks otherwise
- **Set timeouts** — `statement_timeout` of 30s for queries, 5s for simple lookups
- **Free plan:** 60 direct connections. Pro: 200. Plan accordingly
