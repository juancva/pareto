import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createClient } from "@repo/db";

import { tokenOf, type FakeSupabase } from "./fake-supabase";
import {
  ADA,
  MINUTE,
  openScreen,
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

async function openSignedIn() {
  await signIn();
  const screen = openScreen(() => null);
  await wait(2 * SECOND);
  return screen;
}

async function hearProfileChange() {
  supabase.notice(ADA, "profiles");
  await wait(SECOND);
}

async function roleInSession() {
  const { data } = await createClient().auth.getClaims();
  return data?.claims.app_role;
}

it("asks for a new session once when the App Role changed, and not for another change", async () => {
  await openSignedIn();
  await hearProfileChange();
  expect(supabase.newSessionRequests).toBe(0);
  supabase.profile.app_role = "admin";
  await hearProfileChange();
  expect(await roleInSession()).toBe("admin");
  await hearProfileChange();
  expect(supabase.newSessionRequests).toBe(1);
});

it("asks once when the session never gets the role, even across reconnections", async () => {
  supabase.profile.app_role = "admin";
  supabase.newSessionRole = "standard";
  await openSignedIn();
  supabase.dropConnection();
  await wait(10 * SECOND);
  await hearProfileChange();
  expect(supabase.newSessionRequests).toBe(1);
});

it("asks again for a role that an older session lost", async () => {
  supabase.profile.app_role = "admin";
  await openSignedIn();
  await hearProfileChange();
  await signIn(tokenOf("user-1", "standard", 3));
  await hearProfileChange();
  expect(await roleInSession()).toBe("admin");
  expect(supabase.newSessionRequests).toBe(2);
});

it("asks once for the role that a session does not say", async () => {
  await openSignedIn();
  await signIn(tokenOf("user-1", null, 2));
  await hearProfileChange();
  await hearProfileChange();
  expect(await roleInSession()).toBe("standard");
  expect(supabase.newSessionRequests).toBe(1);
});

const refusal = () => Response.json({ code: "bad_request", message: "refused" }, { status: 400 });

it("reports a request that failed, even if the cache was emptied, and asks again later", async () => {
  const { client, onError } = await openSignedIn();
  supabase.profile.app_role = "admin";
  supabase.refuseNewSession = async () => {
    client.clear();
    return refusal();
  };
  await hearProfileChange();
  expect(onError).toHaveBeenCalledOnce();
  supabase.refuseNewSession = null;
  await wait(MINUTE);
  await hearProfileChange();
  expect(await roleInSession()).toBe("admin");
});

it("does not report a request that fails because the person signed out", async () => {
  const { onError } = await openSignedIn();
  supabase.profile.app_role = "admin";
  supabase.refuseNewSession = async () => {
    await signOut();
    return refusal();
  };
  await hearProfileChange();
  expect(supabase.newSessionRequests).toBe(1);
  expect(onError).not.toHaveBeenCalled();
});
