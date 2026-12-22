# ADR-0098: Realtime hooks handle four auth events

Accepted, 2026-05-22.

## Context

Live updates died after an hour or after signing in from another tab, because each hook handled only the events
its author had seen. Includes the former ADR-0079.

## Decision

- `TOKEN_REFRESHED` and `SIGNED_IN`: subscribe again.
- `SIGNED_OUT`: unsubscribe and mark the hook as signed out.
- `USER_UPDATED`: nothing, unless the hook depends on that data.
- A hook with async setup checks the signed-out mark before and after subscribing, or it leaks a channel.

`useRealtimeChannel` in `packages/hooks/src/` implements this. Use it for every broadcast. `useRealtimeProfile` stays
separate on purpose: its channel name depends on the user id, which it must resolve first.

## Consequences

- A new live entity needs one call, not another copy of the listener.
