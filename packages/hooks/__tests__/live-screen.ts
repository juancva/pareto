import { createElement, type ReactNode } from "react";
import { expect, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import {
  focusManager,
  onlineManager,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { createClient } from "@repo/db";

import * as hooks from "../src/index";
import { FakeSupabase, tokenOf } from "./fake-supabase";

export const SECOND = 1_000;
export const MINUTE = 60 * SECOND;
export const ADA = "user:user-1:profile";
export const BOB = "user:user-2:profile";

export const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

export async function signIn(token = tokenOf("user-1")) {
  const session = { access_token: token, refresh_token: "refresh" };
  const { error } = await createClient().auth.setSession(session);
  expect(error).toBeNull();
}

export async function signOut() {
  await createClient().auth.signOut({ scope: "local" });
}

export function openScreen<T>(useScreen: () => T) {
  const onError = vi.fn();
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    defaultOptions: { queries: { retry: false } },
  });
  const view = renderHook(useScreen, {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, createElement(hooks.LiveUpdates), children),
  });
  return { ...view, client, onError };
}

export function openBeside<T>(client: QueryClient, useScreen: () => T) {
  return renderHook(useScreen, {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children),
  });
}

export function openSettings() {
  const screen = openScreen(hooks.useAppSettings);
  return { ...screen, shown: () => screen.result.current.data?.[0]?.value };
}

export function startSupabase(): FakeSupabase {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(0);
  const supabase = new FakeSupabase();
  supabase.install();
  return supabase;
}

export function stopSupabase() {
  cleanup();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
}
