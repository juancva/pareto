import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tokenOf, VISITOR_KEY, type FakeSupabase } from "./fake-supabase";
import {
  ADA,
  BOB,
  MINUTE,
  openSettings,
  SECOND,
  signIn,
  signOut,
  startSupabase,
  stopSupabase,
  wait,
} from "./live-screen";

vi.mock("@supabase/ssr", async (importOriginal) => {
  const { oneClientPerTest } = await import("./fake-supabase");
  return oneClientPerTest(importOriginal);
});

let supabase: FakeSupabase;
beforeEach(() => {
  supabase = startSupabase();
});
afterEach(stopSupabase);

const PUBLIC = "public";
const refusal = { refusedWith: "Unauthorized: You do not have permissions to read" };
const joins = (topic = ADA) => supabase.joinsOf(topic);
const settingsReads = () => supabase.readsOf("get_app_settings");
const secondsBetweenJoins = (topic = ADA) =>
  joins(topic)
    .slice(1)
    .map(({ at }, index) => Math.round((at - (joins(topic)[index]?.at ?? 0)) / SECOND));

async function openListening() {
  await signIn();
  const screen = openSettings();
  await wait(2 * SECOND);
  supabase.reads = [];
  return screen;
}

describe("a channel that never confirms", () => {
  beforeEach(async () => {
    supabase.confirmAfterMs = "never";
    await signIn();
  });

  it("opens again after 5 seconds and a wait that doubles from 1 second to 60", async () => {
    openSettings();
    await wait(8 * MINUTE);
    expect(secondsBetweenJoins().slice(0, 9)).toEqual([6, 7, 9, 13, 21, 37, 65, 65, 65]);
  });

  it("shortens each wait at random by up to half", async () => {
    vi.mocked(Math.random).mockReturnValue(1);
    openSettings();
    await wait(4 * MINUTE);
    expect(secondsBetweenJoins().slice(0, 8)).toEqual([6, 6, 7, 9, 13, 21, 35, 35]);
  });

  it("stays joined while the next opening waits, and a confirmation cancels that opening", async () => {
    openSettings();
    await wait(5.5 * SECOND);
    expect(supabase.isJoined(ADA)).toBe(true);
    supabase.confirm(ADA);
    supabase.confirm(PUBLIC);
    await wait(5 * MINUTE);
    expect(joins()).toHaveLength(1);
  });

  it("waits the whole next turn when a channel closes right after a late confirmation", async () => {
    openSettings();
    await wait(5.5 * SECOND);
    supabase.confirm(ADA);
    await wait(0.1 * SECOND);
    supabase.closeChannel(ADA);
    await wait(1.5 * SECOND);
    expect(joins()).toHaveLength(1);
    await wait(SECOND);
    expect(joins()).toHaveLength(2);
  });

  it("reads once for each opening", async () => {
    openSettings();
    await wait(5.9 * SECOND);
    expect(settingsReads()).toBe(2);
    await wait(7 * SECOND);
    expect(settingsReads()).toBe(3);
  });

  it("stops when the screen unmounts", async () => {
    const { unmount } = openSettings();
    await wait(5.5 * SECOND);
    unmount();
    await wait(5 * MINUTE);
    expect(joins()).toHaveLength(1);
    expect(joins(PUBLIC)).toHaveLength(1);
    expect(vi.getTimerCount()).toBeLessThanOrEqual(1);
  });

  it("opens the topic of another account at once and forgets the old one", async () => {
    openSettings();
    await wait(5.5 * SECOND);
    await signIn(tokenOf("user-2"));
    await wait(0.1 * SECOND);
    expect(joins(BOB)).toHaveLength(1);
    expect(joins(PUBLIC)).toHaveLength(2);
    await wait(5 * MINUTE);
    expect(joins()).toHaveLength(1);
    expect(secondsBetweenJoins(BOB).slice(0, 2)).toEqual([6, 7]);
  });
});

it("ends ready with a server that always confirms after 6 seconds", async () => {
  supabase.confirmAfterMs = 6 * SECOND;
  await signIn();
  const { shown } = openSettings();
  await wait(MINUTE);
  const opened = joins().length;
  supabase.settingValue = "second";
  supabase.notice(ADA, "app_settings");
  await wait(SECOND);
  expect(shown()).toBe("second of user-1");
  await wait(10 * MINUTE);
  expect(joins()).toHaveLength(opened);
});

describe("a channel that the server closes", () => {
  it.each([
    ["the longest waits", 0],
    ["the shortest waits", 1],
  ])("is joined ten times over at least two minutes, with %s", async (_waits, random) => {
    vi.mocked(Math.random).mockReturnValue(random);
    supabase.afterJoin = (topic) => {
      if (topic === ADA && joins().length < 10) supabase.closeChannel(ADA);
    };
    await signIn();
    openSettings();
    while (joins().length < 10) await wait(SECOND);
    const [first, last] = [joins()[0]?.at ?? 0, joins()[9]?.at ?? 0];
    expect(last - first).toBeGreaterThanOrEqual(2 * MINUTE);
    await wait(6 * SECOND);
    expect(joins()).toHaveLength(10);
    expect(settingsReads()).toBeLessThanOrEqual(1 + 10);
    if (random === 0) expect(settingsReads()).toBe(1 + 10);
  });

  it("reads once for each opening when it closes before it confirms", async () => {
    supabase.confirmAfterMs = "never";
    supabase.afterJoin = (topic) => supabase.closeChannel(topic);
    await signIn();
    openSettings();
    await wait(0.9 * SECOND);
    expect(settingsReads()).toBe(2);
    await wait(2 * SECOND);
    expect(settingsReads()).toBe(3);
  });

  it("opens again when the server reports an error and leaves it joined", async () => {
    await openListening();
    supabase.reportError(ADA);
    await wait(2 * SECOND);
    expect(joins()).toHaveLength(2);
  });

  it("has one opening at a time when an error and a close arrive together", async () => {
    await openListening();
    supabase.confirmAfterMs = "never";
    supabase.reportError(ADA);
    supabase.closeChannel(ADA);
    await wait(5 * SECOND);
    expect(joins()).toHaveLength(2);
  });

  it("opens once when the server reports an error, closes it and the tab returns", async () => {
    await openListening();
    supabase.reportError(ADA);
    supabase.closeChannel(ADA);
    await wait(0.5 * SECOND);
    await signIn();
    await wait(0.4 * SECOND);
    expect(joins()).toHaveLength(1);
    await wait(MINUTE);
    expect(joins()).toHaveLength(2);
    expect(settingsReads()).toBe(1);
  });

  it("waits 1 second again only after 60 seconds ready", async () => {
    await openListening();
    supabase.closeChannel(ADA);
    await wait(30 * SECOND);
    supabase.closeChannel(ADA);
    await wait(1.5 * SECOND);
    expect(joins()).toHaveLength(2);
    await wait(62 * SECOND);
    expect(joins()).toHaveLength(3);
    supabase.closeChannel(ADA);
    await wait(1.5 * SECOND);
    expect(joins()).toHaveLength(4);
  });
});

describe("a join that the server answers with an error", () => {
  it.each([
    ["at once", 0],
    ["after 5 seconds, as the real server does", 5_020],
  ])("is not tried again until a different token arrives, refused %s", async (_when, after) => {
    supabase.refuseAfterMs = after;
    supabase.answerJoin = ({ topic }) => (topic.includes("user-1") ? refusal : "ok");
    const token = tokenOf("user-1");
    await signIn(token);
    openSettings();
    await wait(3 * MINUTE);
    await signIn(token);
    await wait(MINUTE);
    expect(joins()).toHaveLength(1);

    supabase.answerJoin = () => "ok";
    await signIn(tokenOf("user-1", "standard", 2));
    await wait(SECOND);
    expect(joins()).toHaveLength(2);
    expect(supabase.isJoined(ADA)).toBe(true);
  });

  it("is retried only by this client, with its own waits, when the server is busy", async () => {
    supabase.answerJoin = ({ topic }) =>
      topic.includes("user-1")
        ? { refusedWith: "ClientJoinRateLimitReached: Too many joins per second" }
        : "ok";
    await signIn();
    openSettings();
    await wait(30 * SECOND);
    expect(secondsBetweenJoins()).toEqual([6, 7, 9]);
  });
});

describe("when the connection drops", () => {
  it("lets the client join again by itself and reads once", async () => {
    await openListening();
    supabase.dropConnection();
    await wait(10 * SECOND);
    expect(joins()).toHaveLength(2);
    expect(settingsReads()).toBe(1);
  });

  it("opens again by itself after a long time without a server", async () => {
    const { shown } = await openListening();
    supabase.isRealtimeDown = true;
    supabase.dropConnection();
    await wait(5 * MINUTE);
    supabase.isRealtimeDown = false;
    supabase.settingValue = "second";
    await wait(75 * SECOND);
    expect(supabase.isJoined(ADA)).toBe(true);
    supabase.settingValue = "third";
    supabase.notice(ADA, "app_settings");
    await wait(SECOND);
    expect(shown()).toBe("third of user-1");
  });
});

describe("who is signed in", () => {
  it("asks for nothing personal as a visitor", async () => {
    openSettings();
    await wait(SECOND);
    expect(joins(PUBLIC)).toHaveLength(1);
    expect(supabase.readsOf("get_my_actor_id")).toBe(0);
    expect(supabase.readsOf("get_my_profile")).toBe(0);
  });

  it("closes the personal topic on sign-out and hears the public one as a visitor", async () => {
    await openListening();
    const consoleMethods = (["log", "warn", "error"] as const).map((method) =>
      vi.spyOn(console, method),
    );
    await signOut();
    await wait(2 * SECOND);
    expect(supabase.isJoined(ADA)).toBe(false);
    expect(joins(PUBLIC).at(-1)?.token).toBe(VISITOR_KEY);
    supabase.reads = [];
    supabase.notice(PUBLIC, "app_settings");
    await wait(SECOND);
    expect(settingsReads()).toBe(1);
    await wait(2 * MINUTE);
    expect(joins()).toHaveLength(1);
    consoleMethods.forEach((method) => expect(method).not.toHaveBeenCalled());
  });

  it("opens the personal topic again after the next sign-in", async () => {
    await openListening();
    await signOut();
    await wait(SECOND);
    await signIn();
    await wait(SECOND);
    expect(joins()).toHaveLength(2);
    expect(supabase.isJoined(ADA)).toBe(true);
  });

  it("leaves the topic of the old account before the new one is known", async () => {
    await openListening();
    supabase.actorAfterMs = SECOND;
    await signIn(tokenOf("user-2"));
    await wait(0.5 * SECOND);
    expect(supabase.isJoined(ADA)).toBe(false);
    await wait(SECOND);
    expect(supabase.isJoined(BOB)).toBe(true);
  });

  it("keeps a healthy channel when the same person returns to the tab", async () => {
    await openListening();
    await signIn();
    await wait(MINUTE);
    expect(joins()).toHaveLength(1);
    expect(joins(PUBLIC)).toHaveLength(1);
  });

  it("closes the topic and reads again when the person no longer has a profile", async () => {
    await openListening();
    supabase.hasActor = false;
    await signIn();
    await wait(6 * SECOND);
    expect(supabase.isJoined(ADA)).toBe(false);
    expect(settingsReads()).toBe(1);
  });

  it("keeps the channel while the person cannot be looked up, and asks again", async () => {
    await openListening();
    supabase.isApiDown = true;
    await signIn();
    await wait(2 * SECOND);
    expect(supabase.isJoined(ADA)).toBe(true);
    supabase.isApiDown = false;
    await wait(MINUTE);
    expect(supabase.readsOf("get_my_actor_id")).toBe(3);
    expect(joins()).toHaveLength(1);
  });

  it.each(["unmount", "sign-out"])(
    "joins nothing when the person is found after %s",
    async (end) => {
      supabase.actorAfterMs = SECOND;
      await signIn();
      const { unmount } = openSettings();
      await wait(SECOND / 2);
      if (end === "unmount") unmount();
      else await signOut();
      await wait(5 * SECOND);
      expect(joins()).toHaveLength(0);
    },
  );
});
