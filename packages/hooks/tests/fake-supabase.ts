import { vi } from "vitest";
import type { createBrowserClient } from "@supabase/ssr";

export const VISITOR_KEY = "visitor-key";

type Frame = [string | null, string | null, string, string, Record<string, unknown>];
type JoinAnswer = "ok" | { refusedWith: string };
interface Join {
  topic: string;
  token: unknown;
  at: number;
}

const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, "");

const LOGIN_PREFIX = "login-of-";

export function tokenOf(userId: string, appRole: string | null = "standard", version = 1): string {
  return [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({
      sub: `${LOGIN_PREFIX}${userId}`,
      app_role: appRole ?? undefined,
      version,
      exp: Math.floor(Date.now() / 1000) + 86_400,
    }),
    "c2lnbmF0dXJl",
  ].join(".");
}

const asksForConfirmation = ({ config }: Record<string, unknown>) =>
  JSON.stringify(config).includes('"replication_ready":true');

function claimsOf(token: unknown): { sub?: string; app_role?: string } {
  const body = typeof token === "string" ? token.split(".")[1] : undefined;
  return body ? JSON.parse(atob(body)) : {};
}

const actorOf = (token: unknown) => claimsOf(token).sub?.replace(LOGIN_PREFIX, "");

type CreateClient = typeof createBrowserClient;
let clientOfThisTest: ReturnType<CreateClient> | null = null;

export async function oneClientPerTest(importOriginal: <T>() => Promise<T>) {
  const original = await importOriginal<{ createBrowserClient: CreateClient }>();
  return {
    ...original,
    createBrowserClient: (url: string, key: string, options: object) =>
      (clientOfThisTest ??= original.createBrowserClient(url, key, {
        ...options,
        isSingleton: false,
      })),
  };
}

export class FakeSupabase {
  joins: Join[] = [];
  confirmAfterMs: number | "never" = 0;
  refuseAfterMs = 5_020;
  replyAfterMs = 0;
  actorAfterMs = 0;
  isRealtimeDown = false;
  isApiDown = false;
  isSessionClosed = false;
  failingReads: string[] = [];
  hasActor = true;
  sockets: FakeSocket[] = [];
  reads: string[] = [];
  profile = { first_name: "Ada", app_role: "standard" };
  newSessionRole: string | null = null;
  newSessionRequests = 0;
  refuseNewSession: (() => Promise<Response>) | null = null;
  settingValue = "first";
  appServerAnswers: () => Promise<Response> = async () => new Response(null);
  answerJoin: (join: Join) => JoinAnswer = ({ topic, token }) =>
    topic === "realtime:public" || topic === `realtime:user:${actorOf(token)}:profile`
      ? "ok"
      : { refusedWith: "Unauthorized: You do not have permissions to read from this topic" };
  afterJoin: (topic: string) => void = () => undefined;

  install() {
    clientOfThisTest = null;
    document.cookie.split("; ").forEach((cookie) => {
      document.cookie = `${cookie.split("=")[0]}=; path=/; max-age=0`;
    });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", VISITOR_KEY);
    vi.stubGlobal("WebSocket", socketOf(this));
    vi.stubGlobal("fetch", (url: string | Request, init?: RequestInit) =>
      this.answerRequest(String(url instanceof Request ? url.url : url), init),
    );
  }

  joinsOf = (topic: string) => this.joins.filter((join) => join.topic === `realtime:${topic}`);
  readsOf = (name: string) => this.reads.filter((read) => read === name).length;

  notice(topic: string, table: string) {
    this.message(topic, "table_changed", { table, id: "random" });
  }

  message(topic: string, event: string, payload: object) {
    this.sockets.forEach((socket) => socket.deliver(`realtime:${topic}`, event, payload));
  }

  closeChannel(topic: string) {
    this.sockets.forEach((socket) => socket.closeChannel(`realtime:${topic}`));
  }

  reportError(topic: string) {
    this.sockets.forEach((socket) => socket.system(`realtime:${topic}`, "error"));
  }

  confirm(topic: string) {
    this.sockets.forEach((socket) => socket.system(`realtime:${topic}`, "ok"));
  }

  dropConnection() {
    this.sockets.forEach((socket) => socket.drop());
  }

  returnToTab() {
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  }

  returnFromFrozenTab() {
    const closed = this.sockets.filter((socket) => socket.readyState === 1);
    closed.forEach((socket) => socket.loseConnection());
    this.returnToTab();
    closed.forEach((socket) => socket.reportClose());
  }

  isJoined = (topic: string) =>
    this.sockets.some((socket) => socket.readyState === 1 && socket.has(`realtime:${topic}`));

  private async answerRequest(url: string, init?: RequestInit): Promise<Response> {
    if (url.startsWith("/")) return this.appServerAnswers();
    const token = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "");
    const { sub } = claimsOf(token);
    const actor = actorOf(token);
    if (url.includes("/auth/v1/token")) {
      this.newSessionRequests += 1;
      if (this.refuseNewSession) return this.refuseNewSession();
      return Response.json({
        access_token: tokenOf(actor ?? "user-1", this.newSessionRole ?? this.profile.app_role, 2),
        refresh_token: "refresh-2",
        token_type: "bearer",
        expires_in: 86_400,
        user: { id: sub ?? "user-1" },
      });
    }
    if (url.includes("/auth/v1/")) return Response.json({ id: sub, aud: "authenticated" });
    const name = url.split("/rpc/")[1] ?? url;
    this.reads.push(name);
    const reply = this.replyTo(name, actor);
    const delay = name === "get_my_actor_id" ? this.actorAfterMs : this.replyAfterMs;
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    return reply;
  }

  private replyTo(name: string, userId: string | undefined): Response {
    if (this.isApiDown || this.failingReads.includes(name))
      return Response.json({ code: "PGRST000", message: "down" }, { status: 503 });
    if (name === "get_public_app_settings") return Response.json([]);
    if (this.isSessionClosed) {
      return Response.json({ code: "28000", message: "session closed" }, { status: 403 });
    }
    if (!userId || (name === "get_my_actor_id" && !this.hasActor)) {
      return Response.json({ code: "42501", message: "permission denied" }, { status: 403 });
    }
    if (name === "get_my_actor_id") return Response.json(userId);
    if (name === "get_my_profile") {
      return Response.json({
        id: userId,
        email: `${userId}@example.test`,
        last_name: null,
        avatar_url: null,
        theme_preference: "light",
        is_active: true,
        updated_at: "2026-01-01T00:00:00Z",
        ...this.profile,
      });
    }
    if (name === "get_app_settings") {
      return Response.json([
        {
          key: "viewer_setting",
          value: `${this.settingValue} of ${userId}`,
          description: null,
          updated_at: "2026-01-01T00:00:00Z",
          is_public: true,
        },
      ]);
    }
    if (name === "get_my_organizations") return Response.json([]);
    return Response.json({ code: "42883", message: `unknown ${name}` }, { status: 404 });
  }
}

const socketOf = (server: FakeSupabase) =>
  class extends FakeSocket {
    constructor() {
      super(server);
    }
  };

class FakeSocket extends EventTarget {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  private channels = new Map<string, { joinRef: string | null; isListening: boolean }>();

  constructor(private server: FakeSupabase) {
    super();
    server.sockets.push(this);
    setTimeout(() => {
      if (server.isRealtimeDown) return this.drop();
      this.readyState = 1;
      this.onopen?.();
    }, 0);
  }

  has = (topic: string) => this.channels.has(topic);

  send(data: string) {
    const [joinRef, ref, topic, event, payload] = JSON.parse(data) as Frame;
    const reply = (status: string, response: object = {}) =>
      this.push([joinRef, ref, topic, "phx_reply", { status, response }]);
    if (event === "phx_leave") this.channels.delete(topic);
    if (event !== "phx_join") return reply("ok");

    const join = { topic, token: payload.access_token, at: Date.now() };
    this.server.joins.push(join);
    const answer = this.server.answerJoin(join);
    if (answer !== "ok") {
      setTimeout(() => reply("error", { reason: answer.refusedWith }), this.server.refuseAfterMs);
      return;
    }

    this.channels.set(topic, { joinRef, isListening: false });
    reply("ok");
    const { confirmAfterMs } = this.server;
    if (asksForConfirmation(payload) && confirmAfterMs !== "never") {
      setTimeout(() => {
        if (this.channels.get(topic)?.joinRef === joinRef) this.system(topic, "ok");
      }, confirmAfterMs);
    }
    setTimeout(
      () => this.server.afterJoin(topic.replace("realtime:", "")),
      confirmAfterMs === 0 ? 1 : 0,
    );
  }

  system(topic: string, status: "ok" | "error") {
    const channel = this.channels.get(topic);
    if (!channel) return;
    channel.isListening = status === "ok";
    const message =
      status === "ok"
        ? "Replication connection established"
        : "Replication connection was not established in time";
    const payload = { extension: "system", status, message, channel: topic };
    this.push([channel.joinRef, null, topic, "system", payload]);
  }

  deliver(topic: string, event: string, payload: object) {
    if (!this.channels.get(topic)?.isListening) return;
    this.push([null, null, topic, "broadcast", { type: "broadcast", event, payload }]);
  }

  closeChannel(topic: string) {
    const channel = this.channels.get(topic);
    if (!channel) return;
    this.channels.delete(topic);
    this.push([channel.joinRef, null, topic, "phx_close", {}]);
  }

  loseConnection() {
    this.readyState = 3;
    this.channels.clear();
  }

  reportClose() {
    this.onclose?.({ code: 1006, reason: "" });
  }

  drop() {
    if (this.readyState === 3) return;
    this.loseConnection();
    this.reportClose();
  }

  close() {
    this.drop();
  }

  private push(frame: Frame) {
    setTimeout(() => {
      if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(frame) });
    }, 0);
  }
}
