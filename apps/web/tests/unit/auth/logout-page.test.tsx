import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { AppError, ERROR_TEXT } from "@repo/db/errors";

const { push, performLogout } = vi.hoisted(() => ({ push: vi.fn(), performLogout: vi.fn() }));
const router = { push };

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/logout", () => ({ performLogout }));

import LogoutPage from "@/app/(auth)/logout/page";

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

it("never leaves while the session can be open, and leaves once when it ends", async () => {
  let finish!: () => void;
  performLogout.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  render(<LogoutPage />);
  expect(screen.getByRole("status")).toHaveTextContent("Signing out");

  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(push).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();

  await act(async () => finish());
  expect(push).toHaveBeenCalledExactlyOnceWith("/login");
});

it("offers to try again when the session could not be ended", async () => {
  performLogout.mockRejectedValue(new AppError("unavailable"));
  render(<LogoutPage />);
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sign out");
  expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.unavailable);
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(push).not.toHaveBeenCalled();
});
