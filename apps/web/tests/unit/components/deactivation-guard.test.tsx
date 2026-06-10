/**
 * Unit tests for DeactivationGuard kick semantics.
 * The kick (toast + signOut + hard redirect) must fire exactly once per mount
 * even if the effect re-runs (late cache updates flipping isActive), and the
 * polling fallback must be wired into useProfile so a missed realtime
 * broadcast still deactivates the session (roadmap Phase 6B-5).
 *
 * @priority P1
 * @type Unit
 * @critical-path Yes
 * @runtime <1s
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";

const { signOut, toastError, useProfileMock } = vi.hoisted(() => ({
  signOut: vi.fn(),
  toastError: vi.fn(),
  useProfileMock: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { signOut } }),
}));
vi.mock("@repo/hooks", () => ({
  useProfile: (options?: unknown) => useProfileMock(options),
}));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: toastError } }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { DeactivationGuard } from "@/components/deactivation-guard";

const locationReplace = vi.fn();
Object.defineProperty(window, "location", {
  value: { replace: locationReplace },
  writable: true,
});

function setProfile(isActive: boolean | undefined) {
  useProfileMock.mockReturnValue({
    data: isActive === undefined ? undefined : { isActive },
  });
}

describe("DeactivationGuard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signOut.mockResolvedValue({ error: null });
  });

  it("does not kick while the profile is loading or active", () => {
    setProfile(undefined);
    const { rerender } = render(<DeactivationGuard />);

    setProfile(true);
    rerender(<DeactivationGuard />);

    expect(signOut).not.toHaveBeenCalled();
    expect(locationReplace).not.toHaveBeenCalled();
  });

  it("kicks once when isActive flips to false (toast + signOut + redirect)", async () => {
    setProfile(false);
    render(<DeactivationGuard />);

    await vi.waitFor(() => expect(locationReplace).toHaveBeenCalledTimes(1));
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(locationReplace).toHaveBeenCalledWith("/login?reason=deactivated");
  });

  it("never double-fires when the effect re-runs after the first kick", async () => {
    setProfile(false);
    const { rerender } = render(<DeactivationGuard />);
    await vi.waitFor(() => expect(locationReplace).toHaveBeenCalledTimes(1));

    // A late cache update flips the dep (false -> true -> false), re-running
    // the effect within the same mount; the kicked ref must latch.
    setProfile(true);
    rerender(<DeactivationGuard />);
    setProfile(false);
    rerender(<DeactivationGuard />);

    await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(locationReplace).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it("redirects even when signOut rejects (server boundary still denies access)", async () => {
    signOut.mockRejectedValueOnce(new Error("network down"));
    setProfile(false);
    render(<DeactivationGuard />);

    await vi.waitFor(() => expect(locationReplace).toHaveBeenCalledTimes(1));
  });

  it("wires the polling fallback into useProfile", () => {
    setProfile(true);
    render(<DeactivationGuard />);

    expect(useProfileMock).toHaveBeenCalledWith({ pollIntervalMs: 10_000 });
  });
});
