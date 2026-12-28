import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusManager, onlineManager } from "@tanstack/react-query";

import { useAdminUsers, useAppSettings, useMyOrganizations, useProfile } from "../src/index";
import { tokenOf, type FakeSupabase } from "./fake-supabase";
import {
  ADA,
  BOB,
  MINUTE,
  openBeside,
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

describe("a screen ends with current data", () => {
  it("after a notice, within half a second", async () => {
    await signIn();
    const { shown } = openSettings();
    await wait(2 * SECOND);
    supabase.settingValue = "second";
    supabase.notice(ADA, "app_settings");
    await wait(SECOND / 2);
    expect(shown()).toBe("second of user-1");
  });

  it("after a change between the first read and the connection", async () => {
    await signIn();
    supabase.confirmAfterMs = 2 * SECOND;
    const { shown } = openSettings();
    await wait(SECOND);
    expect(shown()).toBe("first of user-1");
    supabase.settingValue = "second";
    supabase.notice(ADA, "app_settings");
    await wait(2 * SECOND);
    expect(shown()).toBe("second of user-1");
  });

  it("after a notice during the first read of a screen", async () => {
    await signIn();
    const { client } = openScreen(useProfile);
    await wait(2 * SECOND);
    supabase.replyAfterMs = 3 * SECOND;
    const { result } = openBeside(client, useAppSettings);
    await wait(SECOND);
    supabase.settingValue = "second";
    supabase.notice(ADA, "app_settings");
    await wait(2.5 * SECOND);
    expect(result.current.data?.[0]?.value).toBe("first of user-1");
    await wait(3 * SECOND);
    expect(result.current.data?.[0]?.value).toBe("second of user-1");
    expect(supabase.readsOf("get_app_settings")).toBe(2);
  });

  it("when a joined channel is not listening and never confirms", async () => {
    await signIn();
    supabase.confirmAfterMs = "never";
    const { shown } = openSettings();
    await wait(SECOND);
    supabase.settingValue = "second";
    supabase.notice(ADA, "app_settings");
    await wait(5 * SECOND);
    expect(shown()).toBe("second of user-1");
  });

  it("after a late confirmation, with a change since the deadline", async () => {
    await signIn();
    supabase.confirmAfterMs = "never";
    const { shown } = openSettings();
    await wait(5.6 * SECOND);
    supabase.settingValue = "second";
    supabase.confirm(ADA);
    await wait(5.5 * SECOND);
    expect(shown()).toBe("second of user-1");
  });

  it("after the connection drops and the client joins again by itself", async () => {
    await signIn();
    const { shown } = openSettings();
    await wait(2 * SECOND);
    supabase.dropConnection();
    supabase.settingValue = "second";
    supabase.notice(ADA, "app_settings");
    await wait(10 * SECOND);
    expect(shown()).toBe("second of user-1");
    expect(supabase.isJoined(ADA)).toBe(true);
  });

  it("after another account signs in", async () => {
    await signIn();
    const { shown } = openSettings();
    await wait(2 * SECOND);
    await signIn(tokenOf("user-2"));
    await wait(2 * SECOND);
    expect(shown()).toBe("first of user-2");
    supabase.settingValue = "second";
    supabase.notice(BOB, "app_settings");
    await wait(SECOND);
    expect(shown()).toBe("second of user-2");
    expect(supabase.isJoined(ADA)).toBe(false);
  });

  it("5 minutes after a lost notice", async () => {
    await signIn();
    const { shown } = openSettings();
    await wait(2 * SECOND);
    supabase.settingValue = "second";
    await wait(5 * MINUTE);
    expect(shown()).toBe("second of user-1");
  });
});

describe("how often a screen reads", () => {
  const settingsReads = () => supabase.readsOf("get_app_settings");

  async function openAndForgetReads() {
    await signIn();
    const screen = openSettings();
    await wait(2 * SECOND);
    supabase.reads = [];
    return screen;
  }

  it("reads once more when both topics of a new page are listening", async () => {
    await signIn();
    openSettings();
    await wait(4 * MINUTE);
    expect(settingsReads()).toBe(2);
  });

  it("groups notices that arrive close together, and ignores other tables", async () => {
    await openAndForgetReads();
    supabase.notice(ADA, "app_settings");
    await wait(100);
    supabase.notice(ADA, "app_settings");
    supabase.notice(ADA, "legal_pages");
    await wait(SECOND);
    expect(settingsReads()).toBe(1);
    supabase.notice(ADA, "legal_pages");
    await wait(SECOND);
    expect(settingsReads()).toBe(1);
  });

  it("keeps showing changes while notices never stop and each read is slow", async () => {
    const { shown } = await openAndForgetReads();
    supabase.replyAfterMs = SECOND;
    supabase.settingValue = "second";
    for (let sent = 0; sent < 15; sent += 1) {
      supabase.notice(ADA, "app_settings");
      await wait(300);
    }
    expect(shown()).toBe("second of user-1");
  });

  it("reads once when the tab returns and the network comes back together", async () => {
    await openAndForgetReads();
    focusManager.setFocused(false);
    onlineManager.setOnline(false);
    await wait(MINUTE);
    onlineManager.setOnline(true);
    focusManager.setFocused(true);
    await wait(10 * SECOND);
    expect(settingsReads()).toBe(1);
  });

  it("spreads the read after a reconnect over up to 5 seconds", async () => {
    await openAndForgetReads();
    vi.mocked(Math.random).mockReturnValue(0.999);
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
    await wait(5 * SECOND);
    expect(settingsReads()).toBe(0);
    await wait(SECOND / 2);
    expect(settingsReads()).toBe(1);
  });

  it("reads every 5 minutes in a visible tab, and only on return in a hidden one", async () => {
    await openAndForgetReads();
    await wait(10 * MINUTE + SECOND);
    expect(settingsReads()).toBe(2);
    focusManager.setFocused(false);
    await wait(30 * MINUTE);
    expect(settingsReads()).toBe(2);
    focusManager.setFocused(true);
    await wait(SECOND);
    expect(settingsReads()).toBe(3);
  });

  it("reads the admin users every minute", async () => {
    await signIn();
    openScreen(() =>
      useAdminUsers({
        page: 1,
        pageSize: 10,
        search: "",
        role: null,
        status: null,
        sortBy: "created_at",
        sortDir: "desc",
      }),
    );
    await wait(2 * SECOND);
    supabase.reads = [];
    await wait(3 * MINUTE);
    expect(supabase.readsOf("get_admin_users")).toBe(3);
  });

  it("does not read a paused query, and reads it when it resumes", async () => {
    await signIn();
    let enabled = false;
    const { rerender } = openScreen(() => useMyOrganizations({ enabled }));
    await wait(2 * SECOND);
    supabase.notice(ADA, "organizations");
    await wait(6 * MINUTE);
    expect(supabase.readsOf("get_my_organizations")).toBe(0);
    enabled = true;
    rerender();
    await wait(SECOND);
    expect(supabase.readsOf("get_my_organizations")).toBe(1);
  });
});
