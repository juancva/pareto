import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AppError } from "@repo/db/errors";

const { useOffline } = vi.hoisted(() => ({ useOffline: vi.fn(() => false) }));
vi.mock("next/offline", () => ({ useOffline }));

import { ConnectionNotice, ConnectionProvider } from "@/components/connection-notice";
import { LoadedContent } from "@/components/loaded-content";

const read = (error: Error | null) => ({ data: "saved", error, isFetching: false });
const lost = () => new AppError("network");
const refetchUsers = vi.fn();
const refetchLogs = vi.fn();

const page = (users: Error | null, logs: Error | null) => (
  <ConnectionProvider>
    <header>
      <ConnectionNotice />
    </header>
    <LoadedContent name="the users" query={{ ...read(users), refetch: refetchUsers }}>
      The users
    </LoadedContent>
    <LoadedContent name="the logs" query={{ ...read(logs), refetch: refetchLogs }}>
      The logs
    </LoadedContent>
  </ConnectionProvider>
);
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("a lost connection", () => {
  it("is said once, in the header, and the content stays", () => {
    render(page(lost(), lost()));
    expect(screen.getAllByText(/Connection lost/)).toHaveLength(1);
    expect(screen.getByRole("banner")).toHaveTextContent("Connection lost");
    expect(screen.queryByText(/Could not refresh/)).toBeNull();
    expect(screen.getByText(/The users/)).toBeVisible();
  });

  it("tries again by itself, each time later, until the connection is back", async () => {
    const { rerender } = render(page(lost(), null));
    await pass(3_000);
    expect(refetchUsers).toHaveBeenCalledTimes(1);
    rerender(page(lost(), null));
    await pass(3_000);
    expect(refetchUsers).toHaveBeenCalledTimes(1);
    await pass(3_000);
    expect(refetchUsers).toHaveBeenCalledTimes(2);
    rerender(page(null, null));
    await pass(60_000);
    expect(refetchUsers).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Connection lost/)).toBeNull();
  });

  it("tries every read again on Try now", () => {
    render(page(lost(), lost()));
    fireEvent.click(screen.getByRole("button", { name: "Try now" }));
    expect(refetchUsers).toHaveBeenCalledTimes(1);
    expect(refetchLogs).toHaveBeenCalledTimes(1);
  });

  it("is said as soon as the browser is offline, with nothing to try yet", () => {
    useOffline.mockReturnValueOnce(true);
    render(page(null, null));
    expect(screen.getByRole("banner")).toHaveTextContent("Connection lost");
    expect(screen.queryByRole("button", { name: "Try now" })).toBeNull();
  });

  it("tries again at once when the browser is back online", () => {
    useOffline.mockReturnValue(true);
    const { rerender } = render(page(lost(), null));
    expect(refetchUsers).not.toHaveBeenCalled();
    useOffline.mockReturnValue(false);
    rerender(page(lost(), null));
    expect(refetchUsers).toHaveBeenCalledTimes(1);
  });

  it("leaves any other failure beside its content", () => {
    render(page(new AppError("unavailable"), null));
    expect(screen.getByText(/Could not refresh the users/)).toBeVisible();
    expect(screen.queryByText(/Connection lost/)).toBeNull();
  });

  it("is said beside the content on a page without that header", () => {
    render(
      <LoadedContent name="the users" query={{ ...read(lost()), refetch: refetchUsers }}>
        The users
      </LoadedContent>,
    );
    expect(screen.getByText(/Could not refresh the users/)).toBeVisible();
  });
});
