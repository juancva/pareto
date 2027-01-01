"use client";

import { createClient, forgetRealtimeUser } from "@repo/db";

import { RECOVERY } from "./live/recovery-timing";

export type Topic = string | ((userId: string) => string);

export interface TopicListener {
  onMessage: (event: string, payload: unknown) => void;
  onRecover: (isReconnect: boolean) => void;
}

type Client = ReturnType<typeof createClient>;
type Channel = ReturnType<Client["channel"]>;
type Timer = ReturnType<typeof setTimeout>;

const NO_ACTOR = "42501";
const REFUSED_FOR_THIS_TOKEN = /^(Unauthorized|InvalidJWTToken|MalformedJWT|JwtSignatureError)\b/;

const isAnswerToJoin = ({ cause, message }: Error) =>
  typeof cause === "object" && cause !== null && "reason" in cause && cause.reason === message;

function nextWait(failures: number): number {
  const { firstWaitMs, longestWaitMs, waitVariation } = RECOVERY;
  const wait = Math.min(firstWaitMs * 2 ** failures, longestWaitMs);
  return wait * (1 - Math.random() * waitVariation);
}

export function subscribeToBroadcast(topic: Topic, listener: TopicListener): () => void {
  const connection = new TopicConnection(topic, listener);
  return () => connection.stop();
}

class TopicConnection {
  private readonly client = createClient();
  private readonly stopHearingAuth: () => void;

  private channel: Channel | null = null;
  private name: string | null = null;
  private isListening = false;
  private hasRefetched = false;
  private hasOpenedBefore = false;

  private failures = 0;
  private isOpeningDue = false;
  private latestCheck = 0;
  private nextOpening: Timer | undefined;
  private confirmDeadline: Timer | undefined;
  private steadyTimer: Timer | undefined;

  private userId: string | null | undefined;
  private token: string | undefined;
  private refused: { token: string | undefined } | null = null;

  constructor(
    private readonly topic: Topic,
    private readonly listener: TopicListener,
  ) {
    void this.check();
    const { data } = this.client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") return this.leaveAccount();
      this.token = session?.access_token;
      this.noticeUser(session?.user?.id ?? null);
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") void this.check();
    });
    this.stopHearingAuth = () => data.subscription.unsubscribe();
    document.addEventListener("visibilitychange", this.doubtChannelOfClosedSocket);
  }

  stop(): void {
    document.removeEventListener("visibilitychange", this.doubtChannelOfClosedSocket);
    this.stopHearingAuth();
    this.close();
  }

  private readonly doubtChannelOfClosedSocket = (): void => {
    if (this.isListening && !this.client.realtime.isConnected()) this.expectConfirmation();
  };

  private noticeUser(userId: string | null): void {
    const isAnotherUser = this.userId !== undefined && this.userId !== userId;
    this.userId = userId;
    if (!isAnotherUser) return;
    this.failures = 0;
    if (typeof this.topic === "function") return this.close();
    if (!this.nextOpening) return;
    this.cancelNextOpening();
    this.isOpeningDue = true;
  }

  private leaveAccount(): void {
    this.close();
    this.userId = null;
    this.token = undefined;
    this.refused = null;
    this.failures = 0;
    if (typeof this.topic !== "string") return;
    forgetRealtimeUser(this.client);
    void this.check();
  }

  private async check(): Promise<void> {
    const check = ++this.latestCheck;
    const { topic } = this;
    const name = typeof topic === "function" ? await this.personalName(topic, check) : topic;
    if (!name || check !== this.latestCheck) return;
    if (this.refused && this.refused.token === this.token) return;
    const isWaiting = !this.isOpeningDue && (this.channel || this.nextOpening);
    if (name === this.name && (this.isListening || isWaiting)) return;
    if (name !== this.name) this.failures = 0;
    this.open(name);
  }

  private async personalName(
    nameFor: (userId: string) => string,
    check: number,
  ): Promise<string | null> {
    const { data } = await this.client.auth.getSession();
    if (check !== this.latestCheck) return null;
    if (!data.session) {
      this.close();
      return null;
    }
    this.token = data.session.access_token;
    const { data: actorId, error } = await this.client.rpc("get_my_actor_id");
    if (check !== this.latestCheck) return null;
    if (actorId) return nameFor(actorId);
    if (error && error.code !== NO_ACTOR) {
      this.planOpening();
    } else {
      this.close();
      this.recover();
    }
    return null;
  }

  private open(name: string): void {
    if (name !== this.name) this.hasOpenedBefore = false;
    this.close();
    this.name = name;
    this.refused = null;
    this.expectConfirmation();

    const { token } = this;
    // oxlint-disable-next-line eslint-js/no-restricted-syntax -- the one place that opens a channel
    const channel = this.client.channel(name, {
      config: { private: true, broadcast: { replication_ready: true } },
    });
    this.channel = channel;
    const whileOpen =
      <Args extends unknown[]>(react: (...args: Args) => void) =>
      (...args: Args) => {
        if (channel === this.channel) react(...args);
      };
    channel
      .on(
        "system",
        {},
        whileOpen(({ extension, status }) => {
          if (extension !== "system") return;
          if (status === "ok") this.confirm();
          else this.giveUpOnOpening();
        }),
      )
      .on(
        "broadcast",
        { event: "*" },
        whileOpen(({ event, payload }) => this.listener.onMessage(event, payload)),
      )
      .subscribe(
        whileOpen((status, error) => {
          if (status === "CLOSED") {
            this.channel = null;
            this.giveUpOnOpening();
          } else if (error && REFUSED_FOR_THIS_TOKEN.test(error.message)) {
            this.refuse(token);
          } else if (error && isAnswerToJoin(error)) {
            this.dropChannel();
            this.giveUpOnOpening();
          } else if (status !== "SUBSCRIBED" && this.isListening) {
            this.expectConfirmation();
          }
        }),
      );
  }

  private expectConfirmation(): void {
    clearTimeout(this.steadyTimer);
    clearTimeout(this.confirmDeadline);
    this.isListening = false;
    this.hasRefetched = false;
    this.confirmDeadline = setTimeout(() => this.giveUpOnOpening(), RECOVERY.confirmWithinMs);
  }

  private confirm(): void {
    clearTimeout(this.confirmDeadline);
    this.cancelNextOpening();
    this.isListening = true;
    this.isOpeningDue = false;
    clearTimeout(this.steadyTimer);
    this.steadyTimer = setTimeout(() => {
      this.failures = 0;
    }, RECOVERY.steadyAfterMs);
    this.recover();
  }

  private giveUpOnOpening(): void {
    clearTimeout(this.confirmDeadline);
    clearTimeout(this.steadyTimer);
    this.isListening = false;
    if (!this.hasRefetched) this.recover();
    this.planOpening();
  }

  private refuse(token: string | undefined): void {
    this.close();
    this.refused = { token };
    void this.check();
  }

  private planOpening(): void {
    this.isOpeningDue = false;
    this.nextOpening ??= setTimeout(() => {
      this.nextOpening = undefined;
      this.isOpeningDue = true;
      void this.check();
    }, nextWait(this.failures++));
  }

  private cancelNextOpening(): void {
    clearTimeout(this.nextOpening);
    this.nextOpening = undefined;
  }

  private recover(): void {
    this.hasRefetched = true;
    this.listener.onRecover(this.hasOpenedBefore);
    this.hasOpenedBefore = true;
  }

  private dropChannel(): void {
    const closing = this.channel;
    this.channel = null;
    if (closing) void this.client.removeChannel(closing);
  }

  private close(): void {
    clearTimeout(this.confirmDeadline);
    clearTimeout(this.steadyTimer);
    this.cancelNextOpening();
    this.latestCheck += 1;
    this.isOpeningDue = false;
    this.isListening = false;
    this.name = null;
    this.dropChannel();
  }
}
