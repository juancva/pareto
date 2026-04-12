# Push Notifications: Expo + Supabase

**Rule:** Register push tokens via the `push_tokens` table (upsert on `user_id, device_id`). Send notifications only through the `send-push` Edge Function with a required `idempotency_key`. Never expose tokens or call `send-push` from client code.

## GOOD / BAD

```ts
// BAD: token sent to client and called directly from the app
const token = await getExpoPushToken();
await fetch("https://exp.host/--/api/v2/push/send", {
  body: JSON.stringify({ to: token, title: "Hello", body: "World" }),
});

// GOOD: token stored server-side; sends go through the Edge Function with idempotency
await supabase.from("push_tokens").upsert({ user_id, token, platform, device_id },
  { onConflict: "user_id,device_id" });
// Sending from a server context:
await supabase.functions.invoke("send-push", {
  body: { user_ids: [userId], title: "Hello", body: "World",
          idempotency_key: crypto.randomUUID() },
});
```

## Database schema

```sql
CREATE TABLE push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  device_id TEXT NOT NULL,  -- vendor-specific device identifier (osBuildId or deviceName)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,   -- NULL = active, set to revoke without deleting
  UNIQUE (user_id, device_id)  -- one token per user per device
);
```

## RLS policies

```sql
-- Users read their own tokens only
CREATE POLICY "users_read_own_tokens" ON push_tokens
  FOR SELECT USING (auth.uid() = user_id);

-- Users register their own tokens
CREATE POLICY "users_insert_own_tokens" ON push_tokens
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Service role only for revocation (no user DELETE policy)
-- Revocation is done via UPDATE to set revoked_at, not DELETE
```

Service role inserts/revokes tokens on behalf of users when triggered by webhook events (app uninstall, permission revoke).

## Client-side token registration

```ts
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";
import { createClient } from "@blueprint/db";

async function registerPushToken(userId: string) {
  if (!Device.isDevice) return; // skip in simulator

  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return;

  const token = (await Notifications.getExpoPushTokenAsync()).data;
  const deviceId = Device.osBuildId ?? Device.deviceName ?? "unknown";

  const supabase = createClient();
  await supabase.from("push_tokens").upsert({
    user_id: userId,
    token,
    platform: Platform.OS as "ios" | "android",
    device_id: deviceId,
  }, { onConflict: "user_id,device_id" });
}
```

## Edge Function: send-push

The `send-push` Edge Function sends push notifications via the Expo Push API. Service role only; never callable from the client.

```ts
// supabase/functions/send-push/index.ts (contract)
// Input:
interface SendPushInput {
  user_ids: string[];   // target users (fetches active tokens internally)
  title: string;
  body: string;
  data?: Record<string, unknown>;
  idempotency_key: string; // required; prevents duplicate sends
}

// Output:
interface SendPushOutput {
  sent: number;
  failed: number;
  tickets: ExpoPushTicket[];
}
```

The function:
1. Fetches active tokens (`revoked_at IS NULL`) for each `user_id`
2. Sends to Expo Push API in batches of 100 (Expo limit)
3. Logs results to `system_logs` with the `idempotency_key`
4. Checks `idempotency_key` before sending to prevent duplicate notifications

## Rate limiting

- Max 1 push per user per 60 seconds for the same `data.type`
- Enforced at the Edge Function level via a Supabase RPC check
- Never call `send-push` in a tight loop; batch by `user_ids` array

## Expo push notification setup

Required `app.json` config:

```jsonc
{
  "expo": {
    "plugins": [
      ["expo-notifications", {
        "icon": "./assets/images/notification-icon.png",
        "color": "#208AEF",
        "sounds": []
      }]
    ]
  }
}
```

`expo-notifications` requires a Dev Client build; it will not work in Expo Go.

## Rules

- Never send push tokens to the client; they are internal service credentials
- `idempotency_key` is required for every `send-push` call; use `crypto.randomUUID()` at the call site
- Always check `revoked_at IS NULL` when fetching tokens; do not send to revoked tokens
- Permission request must show before registration; check `status === "granted"`
- Never use `expo-notifications` in Expo Go for production testing; always use Dev Client

## See also

- `agent-os/standards/frontend/expo-dev-client-vs-go.md` — why Dev Client is required for push notifications
- `agent-os/standards/frontend/mobile-auth-flow.md` — token registration should happen after auth session established
- `agent-os/standards/frontend/mobile-testing-strategy.md` — P0 test coverage for push permission flow
