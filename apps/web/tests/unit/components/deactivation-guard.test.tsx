import { describe, it, expect, vi, beforeEach } from "vitest";
import { toAppError } from "@repo/db/errors";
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
  useProfile: useProfileMock,
}));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: toastError } }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { DeactivationGuard } from "@/components/deactivation-guard";

const locationReplace = vi.fn();
Object.defineProperty(window, "location", {
  value: { replace: locationReplace, pathname: "/portal/team", search: "?page=2" },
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

  it("hides stale content and ends only this session after revocation", async () => {
    setProfile(true);
    const { rerender, queryByText } = render(<DeactivationGuard>Private</DeactivationGuard>);
    expect(queryByText("Private")).toBeInTheDocument();
    useProfileMock.mockReturnValue({
      data: { isActive: true },
      error: toAppError({ code: "28000" }),
    });
    rerender(<DeactivationGuard>Private</DeactivationGuard>);
    expect(queryByText("Private")).toBeNull();
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
    await vi.waitFor(() =>
      expect(locationReplace).toHaveBeenCalledWith(
        "/login?reason=session-ended&return-url=%2Fportal%2Fteam%3Fpage%3D2",
      ),
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it("keeps a session during a transient profile failure", () => {
    useProfileMock.mockReturnValue({ data: { isActive: true }, error: toAppError({ code: "" }) });
    const { getByText } = render(<DeactivationGuard>Private</DeactivationGuard>);
    expect(getByText("Private")).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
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
});
