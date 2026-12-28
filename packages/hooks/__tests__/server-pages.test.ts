import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusManager, onlineManager } from "@tanstack/react-query";

import { refreshPage } from "./fake-router";
import type { FakeSupabase } from "./fake-supabase";
import {
  ADA,
  MINUTE,
  openScreen,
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

  it("stop refreshing when the listener is gone", async () => {
    const { unmount } = await openPage();
    supabase.notice("public", "app_settings");
    await wait(100);
    unmount();
    await wait(10 * MINUTE);
    expect(refreshPage).not.toHaveBeenCalled();
  });
});
