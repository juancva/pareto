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
} = vi.hoisted(() => ({
  mockOnAuthStateChange: vi.fn(),
  mockGetSession: vi.fn(),
  mockSetSession: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockRouterPush: vi.fn(),
  mockRouterReplace: vi.fn(),
  mockGetClaims: vi.fn(),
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

  it.each([
    ["the emailed link, once /confirm opened the session", "INITIAL_SESSION", true],
    ["a link of Supabase itself, with the email hook off", "PASSWORD_RECOVERY", false],
  ])("unlocks after %s", async (_link, event, cameViaRecovery) => {
    emitAuthEvent(event, { user: {} });

    render(<UpdatePasswordForm cameViaRecovery={cameViaRecovery} />);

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
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role } } });

    await saveNewPassword();

    await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledExactlyOnceWith(destination));
    expect(mockRouterPush).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Password updated");
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
  });

  it.each([
    ["the recovery session ran out", "session_not_found"],
    ["the session did not start from a link", "current_password_required"],
  ])("asks for a new link when %s", async (_why, code) => {
    mockUpdateUser.mockResolvedValue({ error: { code, message: "raw" } });

    await saveNewPassword();

    expect(await screen.findByText(/request a new one/i)).toBeInTheDocument();
  });
});

describe("UpdatePasswordForm: opening the page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSetSession.mockResolvedValue({ data: { session: { user: {} } }, error: null });
    setWindowHash("");
  });

  it("never opens a session that arrives in the address, which anyone can write", async () => {
    setWindowHash("#access_token=attacker&refresh_token=attacker&type=recovery");
    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    expect(await screen.findByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it("reports the failure it shows when the session cannot be read", async () => {
    const failure = new Error("lock was stolen");
    mockGetSession.mockRejectedValue(failure);
    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() =>
      expect(reportError).toHaveBeenCalledExactlyOnceWith(
        failure,
        expect.objectContaining({ source: "recovery-session" }),
      ),
    );
    const { reference } = vi.mocked(reportError).mock.calls[0]?.[1] as { reference: string };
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
});
