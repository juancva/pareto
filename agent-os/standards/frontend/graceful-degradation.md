# Graceful Degradation & Fallback Patterns

When something breaks, show something useful -- not a blank screen.

## Failure Hierarchy

| Failure type | Severity | Response |
|-------------|----------|----------|
| Auth/login broken | **Blocking** | Show error page, can't continue |
| Payment service down | **Blocking for checkout** | Disable checkout button, show message |
| Realtime disconnected | **Non-blocking** | Show stale data + "Offline" badge |
| Image CDN slow | **Non-blocking** | Show blur placeholder, load in background |
| Analytics service down | **Silent** | Skip tracking, log error, continue normally |

## Realtime → Polling → Stale Data

```ts
const { data, isStale } = useQuery({
  queryKey: ['messages', channelId],
  queryFn: fetchMessages,
  staleTime: 30_000,
  refetchInterval: isRealtimeConnected ? false : 5000, // Poll if realtime is down
});

return (
  <div>
    {isStale && <Banner variant="warning">Showing cached data</Banner>}
    <MessageList messages={data} />
  </div>
);
```

## Retry Strategy

```ts
// React Query exponential backoff config
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 3,
      retryDelay: (attempt) =>
        Math.min(1000 * 2 ** attempt, 30000),
    },
  },
});
```

## Rules

- **Never blank screen** -- always show something (cached data, placeholder, error message)
- **Classify failures** -- blocking vs. non-blocking determines the response
- **Retry automatically** -- exponential backoff for network failures (React Query handles this)
- **Show staleness** -- if data is old, tell the user ("Last updated 5 min ago")
- **Disable, don't crash** -- if Stripe is down, disable the buy button, don't crash the page
- **Silent failures for non-critical** -- analytics, tracking, logging can fail silently
- **Give the user an action** -- retry button, alternative path, or contact support
- See also: `error-boundary-strategy` for component-level error catching
- See also: `async-ui-states` for loading/error/empty/success patterns
