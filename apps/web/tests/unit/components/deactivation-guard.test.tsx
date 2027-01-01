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

let readAt = 0;
function serverAnswers(isActive: boolean | undefined, error: Error | null = null) {
  const data = isActive === undefined ? undefined : { isActive };
  useProfileMock.mockReturnValue({ data, error, dataUpdatedAt: ++readAt, errorUpdatedAt: 0 });
}

describe("DeactivationGuard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signOut.mockResolvedValue({ error: null });
  });

  it("does not kick while the profile is loading or active", () => {
    serverAnswers(undefined);
    const { rerender } = render(<DeactivationGuard />);

    serverAnswers(true);
    rerender(<DeactivationGuard />);

    expect(signOut).not.toHaveBeenCalled();
    expect(locationReplace).not.toHaveBeenCalled();
  });

  it("hides stale content and ends only this session after revocation", async () => {
    serverAnswers(true);
    const { rerender, queryByText } = render(<DeactivationGuard>Private</DeactivationGuard>);
    expect(queryByText("Private")).toBeInTheDocument();
    serverAnswers(true, toAppError({ code: "28000" }));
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
    serverAnswers(true);
    const { rerender, getByText } = render(<DeactivationGuard>Private</DeactivationGuard>);
    serverAnswers(true, toAppError({ code: "" }));
    rerender(<DeactivationGuard>Private</DeactivationGuard>);
    expect(getByText("Private")).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("hides the content and ends the session once when the person is deactivated", async () => {
    serverAnswers(true);
    const { rerender, queryByText } = render(<DeactivationGuard>Private</DeactivationGuard>);
    for (const isActive of [false, true, false]) {
      serverAnswers(isActive);
      rerender(<DeactivationGuard>Private</DeactivationGuard>);
      expect(queryByText("Private") !== null).toBe(isActive);
    }

    await vi.waitFor(() =>
      expect(locationReplace).toHaveBeenCalledExactlyOnceWith("/login?reason=deactivated"),
    );
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["deactivated", false, null],
    ["whose session ended", true, toAppError({ code: "28000" })],
  ])("keeps a new login after an earlier page saw the person %s", (_loss, isActive, error) => {
    serverAnswers(isActive, error);
    const { getByText } = render(<DeactivationGuard>Private</DeactivationGuard>);
    expect(getByText("Private")).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("redirects even when signOut rejects (server boundary still denies access)", async () => {
    signOut.mockRejectedValueOnce(new Error("network down"));
    serverAnswers(true);
    const { rerender } = render(<DeactivationGuard />);
    serverAnswers(false);
    rerender(<DeactivationGuard />);

    await vi.waitFor(() => expect(locationReplace).toHaveBeenCalledTimes(1));
  });
});
