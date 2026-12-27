import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const VISITOR_KEY = "visitor-key";
const PUBLIC_TOPIC = "realtime:legal-pages-updates";
const ADMIN_TOPIC = "realtime:admin-users-updates";
const PROFILE_TOPIC = "realtime:user:user-1:profile";

type Frame = [string | null, string | null, string, string, Record<string, unknown>];

class FakeRealtimeServer extends EventTarget {
  static joins: { topic: string; token: unknown }[] = [];
  static current: FakeRealtimeServer;
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  joinRefs = new Map<string, string | null>();

  constructor() {
    super();
    FakeRealtimeServer.current = this;
    setTimeout(() => this.onopen?.(), 0);
  }

  send(data: string) {
    const [joinRef, ref, topic, event, payload] = JSON.parse(data) as Frame;
    if (event !== "phx_join") return this.reply([joinRef, ref, topic, "phx_reply", OK]);
    FakeRealtimeServer.joins.push({ topic, token: payload.access_token });
    const isRefused = topic !== PUBLIC_TOPIC && payload.access_token === VISITOR_KEY;
    if (!isRefused) this.joinRefs.set(topic, joinRef);
    this.reply([joinRef, ref, topic, "phx_reply", isRefused ? REFUSED : OK]);
  }

  broadcast(topic: string, event: string) {
    if (!this.joinRefs.has(topic)) return;
    this.reply([null, null, topic, "broadcast", { type: "broadcast", event, payload: {} }]);
  }

  reply(frame: Frame) {
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(frame) }), 0);
  }

  close() {
    this.readyState = 3;
    this.onclose?.();
  }
}

const OK = { status: "ok", response: {} };
const REFUSED = {
  status: "error",
  response: {
    reason: "Unauthorized: You do not have permissions to read from this Channel topic",
  },
};

const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, "");
const userToken = [
  encode({ alg: "HS256", typ: "JWT" }),
  encode({ sub: "user-1", exp: Math.floor(Date.now() / 1000) + 86_400 }),
  "c2lnbmF0dXJl",
].join(".");

const joinsOf = (topic: string) =>
  FakeRealtimeServer.joins.filter((join) => join.topic === topic).map(({ token }) => token);

describe("a signed-in page after the person signs out", () => {
  let stopAll: (() => void)[] = [];

  async function signedInPage() {
    const { createClient } = await import("@repo/db");
    const { subscribeToBroadcast } = await import("../src/subscribe-to-broadcast");
    const { auth } = createClient();
    const signIn = async () => {
      const session = { access_token: userToken, refresh_token: "refresh" };
      const { error } = await auth.setSession(session);
      expect(error).toBeNull();
    };
    await signIn();
    const listen = (channel: string | ((userId: string) => string), event: string) => {
      const onChange = vi.fn();
      stopAll.push(subscribeToBroadcast({ channel, event, onChange }));
      return onChange;
    };
    return { listen, signIn, signOut: () => auth.signOut({ scope: "local" }) };
  }

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", VISITOR_KEY);
    vi.stubGlobal("WebSocket", FakeRealtimeServer);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | Request) =>
        Response.json(
          String(url).includes("/rpc/get_my_actor_id")
            ? "user-1"
            : { id: "user-1", aud: "authenticated" },
        ),
      ),
    );
    FakeRealtimeServer.joins = [];
  });

  afterEach(() => {
    stopAll.forEach((stop) => stop());
    stopAll = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("hears a public topic again, joined as a visitor and never with the old session", async () => {
    const { listen, signOut } = await signedInPage();
    const onChange = listen("legal-pages-updates", "legal_page_changed");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(joinsOf(PUBLIC_TOPIC)).toEqual([userToken]);

    await signOut();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(joinsOf(PUBLIC_TOPIC)).toEqual([userToken, VISITOR_KEY]);
    onChange.mockClear();

    FakeRealtimeServer.current.broadcast(PUBLIC_TOPIC, "legal_page_changed");
    await vi.advanceTimersByTimeAsync(100);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("asks once for a topic that refuses visitors, and stays quiet", async () => {
    const consoleMethods = (["log", "warn", "error"] as const).map((method) =>
      vi.spyOn(console, method),
    );
    const { listen, signOut } = await signedInPage();
    const onChange = listen("admin-users-updates", "changed");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(joinsOf(ADMIN_TOPIC)).toEqual([userToken]);

    await signOut();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(joinsOf(ADMIN_TOPIC)).toEqual([userToken, VISITOR_KEY]);
    expect(onChange).not.toHaveBeenCalled();
    consoleMethods.forEach((method) => expect(method).not.toHaveBeenCalled());
  });

  it("hears a topic that refused the visitor after the next sign-in, and refetches once", async () => {
    const { listen, signIn, signOut } = await signedInPage();
    const onChange = listen("admin-users-updates", "changed");
    await vi.advanceTimersByTimeAsync(1_000);
    await signOut();
    await vi.advanceTimersByTimeAsync(1_000);

    await signIn();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(joinsOf(ADMIN_TOPIC)).toEqual([userToken, VISITOR_KEY, userToken]);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("leaves the topic of the person closed", async () => {
    const { listen, signOut } = await signedInPage();
    listen((userId) => `user:${userId}:profile`, "profile_updated");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(joinsOf(PROFILE_TOPIC)).toEqual([userToken]);

    await signOut();
    await vi.advanceTimersByTimeAsync(120_000);

    expect(joinsOf(PROFILE_TOPIC)).toEqual([userToken]);
  });
});
