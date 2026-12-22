import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const {
  mockOnAuthStateChange,
  mockGetSession,
  mockSetSession,
  mockUpdateUser,
  mockRouterPush,
  mockRouterReplace,
  mockGetClaims,
  mockLogAuthEvent,
  mockReplaceState,
} = vi.hoisted(() => ({
  mockOnAuthStateChange: vi.fn(),
  mockGetSession: vi.fn(),
  mockSetSession: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockRouterPush: vi.fn(),
  mockRouterReplace: vi.fn(),
  mockGetClaims: vi.fn(),
  mockLogAuthEvent: vi.fn(),
  mockReplaceState: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({
    auth: {
      onAuthStateChange: mockOnAuthStateChange,
      getSession: mockGetSession,
      setSession: mockSetSession,
      updateUser: mockUpdateUser,
      getClaims: mockGetClaims,
    },
  })),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockRouterPush,
    replace: mockRouterReplace,
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/update-password",
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/auth/server-actions", () => ({
  logAuthEvent: mockLogAuthEvent,
}));

import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { ERROR_TEXT } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { toast } from "@/components/ui/sonner";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

function setupAuthStateNoSession() {
  mockOnAuthStateChange.mockImplementation(
    (callback: (event: string, session: unknown) => void) => {
      callback("INITIAL_SESSION", null);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    },
  );
}

function setWindowHash(hash: string) {
  Object.defineProperty(window, "location", {
    value: {
      hash,
      pathname: "/update-password",
      href: `http://localhost/update-password${hash}`,
    },
    writable: true,
    configurable: true,
  });
}

describe("UpdatePasswordForm: who may change the password", () => {
  function emitAuthEvent(event: string, session: unknown) {
    mockOnAuthStateChange.mockImplementation((callback: (e: string, s: unknown) => void) => {
      callback(event, session);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: { user: {} } }, error: null });
    setWindowHash("");
  });

  it("stays locked for an ordinary open session", async () => {
    emitAuthEvent("INITIAL_SESSION", { user: {} });

    render(<UpdatePasswordForm />);

    expect(await screen.findByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save new password/i })).not.toBeInTheDocument();
  });

  it("unlocks after a recovery link", async () => {
    emitAuthEvent("PASSWORD_RECOVERY", { user: {} });

    render(<UpdatePasswordForm />);

    expect(await screen.findByRole("button", { name: /save new password/i })).toBeInTheDocument();
  });

  async function saveNewPassword() {
    emitAuthEvent("PASSWORD_RECOVERY", { user: {} });
    render(<UpdatePasswordForm />);
    fireEvent.change(await screen.findByLabelText("New password"), {
      target: { value: "Abcdefg1" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "Abcdefg1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save new password/i }));
  }

  it.each([
    ["admin", "/admin/dashboard"],
    ["standard", "/portal/dashboard"],
  ])("takes a signed-in %s to %s, in place of the reset form", async (app_role, destination) => {
    mockUpdateUser.mockResolvedValue({ error: null });
    mockLogAuthEvent.mockResolvedValue(undefined);
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role } } });

    await saveNewPassword();

    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledExactlyOnceWith(destination));
    expect(mockRouterPush).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Password updated");
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  });

  it("asks for a new link, not for a login, when the recovery session ran out", async () => {
    mockUpdateUser.mockResolvedValue({ error: { code: "session_not_found", message: "raw" } });

    await saveNewPassword();

    expect(await screen.findByText(/request a new one/i)).toBeInTheDocument();
  });
});

describe("UpdatePasswordForm — adoptHashSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSetSession.mockResolvedValue({ data: { session: { user: {} } }, error: null });
    setWindowHash("");
    vi.spyOn(window.history, "replaceState").mockImplementation(mockReplaceState);
  });

  it("adopts a valid recovery hash, shows the form, and cleans the URL", async () => {
    setWindowHash("#access_token=tok_access&refresh_token=tok_refresh&type=recovery");

    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /save new password/i })).toBeInTheDocument();
    });

    expect(mockSetSession).toHaveBeenCalledWith({
      access_token: "tok_access",
      refresh_token: "tok_refresh",
    });

    expect(mockReplaceState).toHaveBeenCalledWith(null, "", "/update-password");
  });

  it("skips adoption for type=signup and falls through to Link expired state", async () => {
    setWindowHash("#access_token=tok_access&refresh_token=tok_refresh&type=signup");

    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
    expect(mockReplaceState).not.toHaveBeenCalled();
  });

  it("skips adoption when access_token is missing from the hash", async () => {
    setWindowHash("#refresh_token=tok_refresh&type=recovery");

    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it("skips adoption when refresh_token is missing from the hash", async () => {
    setWindowHash("#access_token=tok_access&type=recovery");

    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it("falls through to Link expired when setSession returns an error and does NOT clean the URL", async () => {
    setWindowHash("#access_token=tok_access&refresh_token=tok_refresh&type=recovery");

    mockSetSession.mockResolvedValue({
      data: { session: null },
      error: { message: "Token expired" },
    });

    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).toHaveBeenCalledOnce();
    expect(mockReplaceState).not.toHaveBeenCalled();
  });

  it("does not call a link expired when it could not be checked, and reports it", async () => {
    setWindowHash("#access_token=tok_access&refresh_token=tok_refresh&type=recovery");
    const offline = new AuthRetryableFetchError("Failed to fetch", 0);
    mockSetSession.mockResolvedValue({ data: { session: null }, error: offline });
    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    expect(await screen.findByText(ERROR_TEXT.network)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText(/expired/i)).not.toBeInTheDocument();
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      offline,
      expect.objectContaining({ source: "recovery-session", code: "network" }),
    );
  });

  it("keeps checking, without calling the link expired, while a slow network adopts it", async () => {
    setWindowHash("#access_token=tok_access&refresh_token=tok_refresh&type=recovery");
    let finishAdoption: (value: unknown) => void = () => {};
    mockSetSession.mockReturnValue(new Promise((resolve) => (finishAdoption = resolve)));
    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => expect(mockSetSession).toHaveBeenCalledOnce());
    expect(screen.queryByText(/expired/i)).not.toBeInTheDocument();
    finishAdoption({ data: { session: { user: {} } }, error: null });
    expect(await screen.findByRole("button", { name: /save new password/i })).toBeInTheDocument();
  });

  it.each([
    ["setSession", mockSetSession, "#access_token=a&refresh_token=r&type=recovery"],
    ["getSession", mockGetSession, ""],
  ])("reports the failure it shows when %s rejects", async (_call, method, hash) => {
    setWindowHash(hash);
    const failure = new Error("lock was stolen");
    method.mockRejectedValue(failure);
    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() =>
      expect(reportError).toHaveBeenCalledExactlyOnceWith(
        failure,
        expect.objectContaining({ source: "recovery-session" }),
      ),
    );
    const { reference } = vi.mocked(reportError).mock.calls[0][1] as { reference: string };
    expect(await screen.findByText(new RegExp(reference))).toBeInTheDocument();
  });

  it("does not call a link expired when getSession could not check it", async () => {
    const offline = new AuthRetryableFetchError("Failed to fetch", 0);
    mockGetSession.mockResolvedValue({ data: { session: null }, error: offline });
    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    expect(await screen.findByText(ERROR_TEXT.network)).toBeInTheDocument();
    expect(screen.queryByText(/expired/i)).not.toBeInTheDocument();
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      offline,
      expect.objectContaining({ source: "recovery-session", code: "network" }),
    );
  });

  it("skips adoption entirely when there is no hash fragment and does not call setSession", async () => {
    setWindowHash("");

    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
    expect(mockReplaceState).not.toHaveBeenCalled();
  });

  it("adoptHashSession returns false immediately when window is undefined (SSR guard)", async () => {
    setWindowHash("");
    setupAuthStateNoSession();

    expect(() => render(<UpdatePasswordForm />)).not.toThrow();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
  });
});
