import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { rpc, signOut, toastError } = vi.hoisted(() => ({
  rpc: vi.fn(),
  signOut: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc, auth: { signOut } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: toastError } }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { profileKeys } from "@repo/hooks";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { RAW_PROFILE } from "../../utils/raw-profile";

const locationReplace = vi.fn();
Object.defineProperty(window, "location", {
  value: { replace: locationReplace, pathname: "/portal/team", search: "?page=2" },
  writable: true,
});

const ACTIVE = { data: { ...RAW_PROFILE, is_active: true }, error: null };
const DEACTIVATED = { data: { ...RAW_PROFILE, is_active: false }, error: null };
const SESSION_IS_OVER = { data: null, error: { code: "28000", message: "ended" } };
const OUTAGE = { data: null, error: { code: "XX000", message: "down" } };
const TO_LOGIN_AND_BACK = "/login?reason=session-ended&return-url=%2Fportal%2Fteam%3Fpage%3D2";

let client: QueryClient;

const settle = () => act(() => vi.advanceTimersByTimeAsync(100));
const content = () => screen.queryByText("Private");

async function openApp(reply: object) {
  rpc.mockResolvedValue(reply);
  render(
    <QueryClientProvider client={client}>
      <DeactivationGuard>Private</DeactivationGuard>
    </QueryClientProvider>,
  );
  await settle();
}

async function hear(reply: object) {
  rpc.mockResolvedValue(reply);
  await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
  await settle();
}

const cacheProfile = (isActive: boolean, updatedAt = Date.now()) =>
  client.setQueryData<object>(profileKeys.mine(), { isActive }, { updatedAt });
const cacheEndedSession = () => {
  cacheProfile(true);
  return client.prefetchQuery({
    queryKey: profileKeys.mine(),
    queryFn: () => Promise.reject(SESSION_IS_OVER.error),
  });
};

describe("DeactivationGuard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    signOut.mockResolvedValue({ error: null });
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hides stale content and ends only this session after revocation", async () => {
    await openApp(ACTIVE);
    expect(content()).toBeInTheDocument();
    await hear(SESSION_IS_OVER);
    expect(content()).toBeNull();
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
    expect(locationReplace).toHaveBeenCalledWith(TO_LOGIN_AND_BACK);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("keeps a session during a transient profile failure", async () => {
    await openApp(ACTIVE);
    await hear(OUTAGE);
    expect(content()).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("hides the content and ends the session once when the person is deactivated", async () => {
    await openApp(ACTIVE);
    await hear(DEACTIVATED);
    expect(content()).toBeNull();
    await hear(ACTIVE);
    await hear(DEACTIVATED);
    expect(locationReplace).toHaveBeenCalledExactlyOnceWith("/login?reason=deactivated");
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["was deactivated", () => cacheProfile(false), ACTIVE],
    ["was deactivated, and the server is down", () => cacheProfile(false), OUTAGE],
    ["had no session", cacheEndedSession, ACTIVE],
  ])("keeps a new login after an earlier page saw that the person %s", async (_loss, see, now) => {
    await see();
    vi.advanceTimersByTime(1000);
    await openApp(now);
    expect(content()).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();
  });

  it.each([
    ["deactivated", () => cacheProfile(false), DEACTIVATED, "/login?reason=deactivated"],
    ["without a session", cacheEndedSession, SESSION_IS_OVER, TO_LOGIN_AND_BACK],
  ])("takes out a person who is still %s", async (_loss, see, reply, destination) => {
    await see();
    vi.advanceTimersByTime(1000);
    await openApp(reply);
    expect(content()).toBeNull();
    expect(locationReplace).toHaveBeenCalledExactlyOnceWith(destination);
  });

  it("hears that the session ended when the clock of the server is ahead", async () => {
    cacheProfile(true, Date.now() + 120_000);
    await openApp(ACTIVE);
    await hear(SESSION_IS_OVER);
    expect(content()).toBeNull();
  });

  it("redirects even when signOut rejects (server boundary still denies access)", async () => {
    signOut.mockRejectedValueOnce(new Error("network down"));
    await openApp(ACTIVE);
    await hear(DEACTIVATED);
    expect(locationReplace).toHaveBeenCalledTimes(1);
  });
});
