import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusManager, onlineManager } from "@tanstack/react-query";

import { refreshPage } from "./fake-router";
import type { FakeSupabase } from "./fake-supabase";
import {
  ADA,
  MINUTE,
  openScreen,
  openSettings,
  SECOND,
  signIn,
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

async function openPage() {
  const page = openScreen(() => null);
  await wait(3 * SECOND);
  refreshPage.mockClear();
  return page;
}

describe("the server parts of the visible page", () => {
  it.each(["app_settings", "legal_pages"])(
    "refresh once for a visitor after a notice about %s, when the save had time to clear its cache",
    async (table) => {
      await openPage();
      supabase.notice("public", table);
      await wait(0.9 * SECOND);
      expect(refreshPage).not.toHaveBeenCalled();
      await wait(MINUTE);
      expect(refreshPage).toHaveBeenCalledOnce();
    },
  );

  it("refresh once for a person who hears the same change on both topics", async () => {
    await signIn();
    await openPage();
    supabase.notice(ADA, "app_settings");
    await wait(300);
    supabase.notice("public", "app_settings");
    await wait(MINUTE);
    expect(refreshPage).toHaveBeenCalledOnce();
  });

  it("give a second save its own second, because its cache clears later", async () => {
    await openPage();
    supabase.notice("public", "app_settings");
    await wait(0.9 * SECOND);
    supabase.notice("public", "legal_pages");
    await wait(0.9 * SECOND);
    expect(refreshPage).not.toHaveBeenCalled();
    await wait(SECOND);
    expect(refreshPage).toHaveBeenCalledOnce();
  });

  it("do not refresh for a table that only browser queries use", async () => {
    await openPage();
    supabase.notice("public", "profiles");
    await wait(MINUTE);
    expect(refreshPage).not.toHaveBeenCalled();
  });

  it("refresh every 5 minutes in a visible tab, and only on return in a hidden one", async () => {
    await openPage();
    await wait(10 * MINUTE);
    expect(refreshPage).toHaveBeenCalledTimes(2);
    focusManager.setFocused(false);
    supabase.notice("public", "app_settings");
    await wait(30 * MINUTE);
    expect(refreshPage).toHaveBeenCalledTimes(2);
    focusManager.setFocused(true);
    await wait(2 * SECOND);
    expect(refreshPage).toHaveBeenCalledTimes(3);
  });

  it("refresh once after the first connection, for a change made while the page loaded", async () => {
    refreshPage.mockClear();
    openScreen(() => null);
    await wait(MINUTE);
    expect(refreshPage).toHaveBeenCalledOnce();
  });

  it("wait for the network instead of refreshing without it, then refresh once", async () => {
    await openPage();
    onlineManager.setOnline(false);
    await wait(10 * MINUTE);
    expect(refreshPage).not.toHaveBeenCalled();
    onlineManager.setOnline(true);
    await wait(MINUTE);
    expect(refreshPage).toHaveBeenCalledOnce();
  });

  it.each([
    ["cannot be reached", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["is replaced by an error of its proxy", async () => new Response(null, { status: 502 })],
  ])(
    "keep what is on screen while the server %s, because Next would reload the page and lose unsaved text",
    async (_case, answer) => {
      await openPage();
      const healthy = supabase.appServerAnswers;
      supabase.appServerAnswers = answer;
      supabase.notice("public", "app_settings");
      await wait(10 * MINUTE);
      expect(refreshPage).not.toHaveBeenCalled();
      supabase.appServerAnswers = healthy;
      await wait(5 * MINUTE);
      expect(refreshPage).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ["a visitor", "Supabase", () => (supabase.isApiDown = true)],
    [
      "a visitor",
      "the read of a public page",
      () => supabase.failingReads.push("get_public_app_settings"),
    ],
    ["a person", "Supabase", () => (supabase.isApiDown = true)],
    ["a person", "the read of the guards", () => supabase.failingReads.push("get_my_profile")],
  ])(
    "keep what %s has on screen while %s fails, because an error page would replace it and lose unsaved text",
    async (who, _what, fail) => {
      if (who === "a person") await signIn();
      await openPage();
      fail();
      supabase.notice("public", "app_settings");
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await wait(10 * MINUTE);
      expect(refreshPage).not.toHaveBeenCalled();
      supabase.isApiDown = false;
      supabase.failingReads = [];
      await wait(5 * MINUTE);
      expect(refreshPage).toHaveBeenCalledOnce();
    },
  );

  it("refresh when the server closed the session, so the guard sends the person to log in", async () => {
    await signIn();
    await openPage();
    supabase.isSessionClosed = true;
    await wait(5 * MINUTE);
    expect(refreshPage).toHaveBeenCalledOnce();
  });

  it("stay as they are after a new release, because Next would reload the page and lose unsaved text, while the queries stay live", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "build-1");
    let serverBuild = "build-1";
    supabase.appServerAnswers = async () =>
      new Response(null, { headers: { "X-Build-Id": serverBuild } });
    await signIn();
    const { shown } = openSettings();
    await wait(3 * SECOND);
    refreshPage.mockClear();
    supabase.notice("public", "app_settings");
    await wait(3 * SECOND);
    expect(refreshPage).toHaveBeenCalledOnce();

    serverBuild = "build-2";
    supabase.settingValue = "second";
    supabase.notice("public", "app_settings");
    await wait(10 * MINUTE);
    expect(refreshPage).toHaveBeenCalledOnce();
    expect(shown()).toBe("second of user-1");
  });

  it("refresh in an app without the file that the check asks for", async () => {
    await openPage();
    supabase.appServerAnswers = async () => new Response(null, { status: 404 });
    supabase.notice("public", "app_settings");
    await wait(MINUTE);
    expect(refreshPage).toHaveBeenCalledOnce();
  });

  it("do not refresh when the server answers after the listener is gone", async () => {
    const { unmount } = await openPage();
    supabase.appServerAnswers = () =>
      new Promise((answer) => setTimeout(() => answer(new Response(null)), 3 * SECOND));
    supabase.notice("public", "app_settings");
    await wait(2 * SECOND);
    unmount();
    await wait(MINUTE);
    expect(refreshPage).not.toHaveBeenCalled();
  });

  it("stop refreshing when the listener is gone", async () => {
    const { unmount } = await openPage();
    supabase.notice("public", "app_settings");
    await wait(100);
    unmount();
    await wait(10 * MINUTE);
    expect(refreshPage).not.toHaveBeenCalled();
  });
});
