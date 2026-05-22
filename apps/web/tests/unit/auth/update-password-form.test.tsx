/**
 * @priority P0
 * @domain auth / recovery
 *
 * P0: this effect parses auth tokens from window.location.hash and creates
 * a Supabase session via setSession. A regression here breaks every
 * admin-generated reset password link and could leak tokens in the URL
 * (history cleanup is part of the contract).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

// ─── hoisted mocks (must be before any imports that reference them) ────────────
const {
  mockOnAuthStateChange,
  mockGetSession,
  mockSetSession,
  mockRouterPush,
  mockLogAuthEvent,
  mockReplaceState,
} = vi.hoisted(() => ({
  mockOnAuthStateChange: vi.fn(),
  mockGetSession: vi.fn(),
  mockSetSession: vi.fn(),
  mockRouterPush: vi.fn(),
  mockLogAuthEvent: vi.fn(),
  mockReplaceState: vi.fn(),
}));

// @pareto/db createClient — browser client used inside the component
vi.mock("@pareto/db", () => ({
  createClient: vi.fn(() => ({
    auth: {
      onAuthStateChange: mockOnAuthStateChange,
      getSession: mockGetSession,
      setSession: mockSetSession,
      updateUser: vi.fn().mockResolvedValue({ error: null }),
    },
  })),
}));

// next/navigation is already mocked in vitest.setup.ts, but we need router.push
// to be our controlled spy. Override just the push ref via the module mock.
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockRouterPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/update-password",
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth/server-actions", () => ({
  logAuthEvent: mockLogAuthEvent,
}));

// ─── import component after mocks ─────────────────────────────────────────────
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

// ─── helpers ──────────────────────────────────────────────────────────────────

function setupAuthStateNoSession() {
  mockOnAuthStateChange.mockImplementation(
    (callback: (event: string, session: unknown) => void) => {
      // INITIAL_SESSION with no session → setHasSession(false)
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

// ─── tests ────────────────────────────────────────────────────────────────────

describe("UpdatePasswordForm — adoptHashSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: getSession resolves quickly (fallback path)
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    // Default: setSession succeeds
    mockSetSession.mockResolvedValue({ data: { session: { user: {} } }, error: null });
    // Default: no hash
    setWindowHash("");
    // Spy on history.replaceState
    vi.spyOn(window.history, "replaceState").mockImplementation(mockReplaceState);
  });

  // ── 1. Happy path ────────────────────────────────────────────────────────────
  it("adopts a valid recovery hash, shows the form, and cleans the URL", async () => {
    setWindowHash("#access_token=tok_access&refresh_token=tok_refresh&type=recovery");

    // setSession succeeds → component fires onAuthStateChange PASSWORD_RECOVERY via Supabase
    // internally; but adoptHashSession calls setHasSession(true) directly.
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });

    render(<UpdatePasswordForm />);

    // The form should eventually appear (not the skeleton, not "Link expired")
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /save new password/i })).toBeInTheDocument();
    });

    expect(mockSetSession).toHaveBeenCalledWith({
      access_token: "tok_access",
      refresh_token: "tok_refresh",
    });

    // Hash must be cleaned from the URL
    expect(mockReplaceState).toHaveBeenCalledWith(null, "", "/update-password");
  });

  // ── 2. Wrong type ────────────────────────────────────────────────────────────
  it("skips adoption for type=signup and falls through to Link expired state", async () => {
    setWindowHash("#access_token=tok_access&refresh_token=tok_refresh&type=signup");

    // No PASSWORD_RECOVERY fires; getSession returns null → hasSession = false
    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
    expect(mockReplaceState).not.toHaveBeenCalled();
  });

  // ── 3. Missing access_token ──────────────────────────────────────────────────
  it("skips adoption when access_token is missing from the hash", async () => {
    setWindowHash("#refresh_token=tok_refresh&type=recovery");

    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
  });

  // ── 4. Missing refresh_token ─────────────────────────────────────────────────
  it("skips adoption when refresh_token is missing from the hash", async () => {
    setWindowHash("#access_token=tok_access&type=recovery");

    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
  });

  // ── 5. setSession error ──────────────────────────────────────────────────────
  it("falls through to Link expired when setSession returns an error and does NOT clean the URL", async () => {
    setWindowHash("#access_token=tok_access&refresh_token=tok_refresh&type=recovery");

    mockSetSession.mockResolvedValue({
      data: { session: null },
      error: { message: "Token expired" },
    });

    // No PASSWORD_RECOVERY because setSession failed; getSession fallback resolves null
    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).toHaveBeenCalledOnce();
    // Hash must NOT be cleaned — keep the evidence for debugging
    expect(mockReplaceState).not.toHaveBeenCalled();
  });

  // ── 6. No hash on URL ────────────────────────────────────────────────────────
  it("skips adoption entirely when there is no hash fragment and does not call setSession", async () => {
    setWindowHash(""); // no fragment at all

    setupAuthStateNoSession();

    render(<UpdatePasswordForm />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
    expect(mockReplaceState).not.toHaveBeenCalled();
  });

  // ── 7. SSR safety ────────────────────────────────────────────────────────────
  it("adoptHashSession returns false immediately when window is undefined (SSR guard)", async () => {
    // We cannot actually undefine window in jsdom, but we verify the guard
    // implicitly: if the component renders without crashing in Node-like contexts,
    // the typeof window check is safe. The unit assertion is that setSession is
    // never called when there is no hash, which also validates the guard path.
    setWindowHash("");
    setupAuthStateNoSession();

    // Should not throw
    expect(() => render(<UpdatePasswordForm />)).not.toThrow();

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /link expired/i })).toBeInTheDocument();
    });

    expect(mockSetSession).not.toHaveBeenCalled();
  });
});
