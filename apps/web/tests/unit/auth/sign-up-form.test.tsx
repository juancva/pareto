import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockInvoke, mockSignUp, mockPush, mockRefresh, mockRecordConsent, mockCheckShownTerms } =
  vi.hoisted(() => ({
    mockInvoke: vi.fn(),
    mockSignUp: vi.fn(),
    mockPush: vi.fn(),
    mockRefresh: vi.fn(),
    mockRecordConsent: vi.fn(),
    mockCheckShownTerms: vi.fn(),
  }));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: { signUp: mockSignUp },
    functions: { invoke: mockInvoke },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  useSearchParams: () => new URLSearchParams("return-url=/portal/team"),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/auth/server-actions", () => ({
  recordConsent: mockRecordConsent,
}));
vi.mock("@/lib/auth/check-shown-terms", () => ({ checkShownTerms: mockCheckShownTerms }));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { AuthApiError } from "@supabase/supabase-js";
import { ERROR_TEXT } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { SignUpForm } from "@/components/auth/sign-up-form";

function submitSignUp(shownVersions: string | null = null) {
  render(<SignUpForm shownVersions={shownVersions} />);
  if (shownVersions) fireEvent.click(screen.getByRole("checkbox"));
  fillAccount();
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
}

function fillAccount() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Str0ngPass!" } });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "Str0ngPass!" },
  });
}

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

describe("SignUpForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRecordConsent.mockResolvedValue({ data: null, error: null });
    mockCheckShownTerms.mockResolvedValue({ data: null, error: null });
    mockSignUp.mockResolvedValue({
      data: { user: { id: "new-user", identities: [{ id: "identity" }] }, session: null },
      error: null,
    });
  });

  it("sends the confirmation link through /callback, which signs the user in before the target page", async () => {
    submitSignUp();

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledOnce());
    const link = new URL(mockSignUp.mock.calls[0]![0].options.emailRedirectTo);
    expect(link.origin + link.pathname).toBe("https://app.example.com/callback");
    expect(link.searchParams.get("next")).toBe("/portal/team");
  });

  it("asks for the welcome email when signing up also signs in, and moves on if it fails", async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error("function is down") });
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: "new-user", identities: [{ id: "identity" }] },
        session: { access_token: "jwt" },
      },
      error: null,
    });

    submitSignUp();

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
    expect(mockInvoke).toHaveBeenCalledExactlyOnceWith("send-welcome-email", { timeout: 3_000 });
    await waitFor(() =>
      expect(reportError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ message: "function is down" }),
        expect.objectContaining({ source: "sign-up.welcome-email" }),
      ),
    );
  });

  describe("when the terms are asked for", () => {
    const signedIn = {
      data: {
        user: { id: "new-user", identities: [{ id: "identity" }] },
        session: { access_token: "jwt" },
      },
      error: null,
    };

    beforeEach(() => {
      mockInvoke.mockResolvedValue({ data: null, error: null });
      mockSignUp.mockResolvedValue(signedIn);
    });

    it("sends the versions that the page showed, once", async () => {
      submitSignUp("3,2");
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
      expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("3,2");
      expect(reportError).not.toHaveBeenCalled();
    });

    it("tells the server that no version was accepted when the form asked for no terms", async () => {
      submitSignUp(null);
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
      expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith(null);
      expect(reportError).not.toHaveBeenCalled();
    });

    it.each(["3,2", null])(
      "creates no account when the server says that %s is not what is published",
      async (shownVersions) => {
        mockCheckShownTerms.mockResolvedValue({ data: null, error: { code: "terms_changed" } });
        submitSignUp(shownVersions);

        expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.terms_changed);
        expect(mockCheckShownTerms).toHaveBeenCalledExactlyOnceWith(shownVersions);
        expect(mockRefresh).toHaveBeenCalledOnce();
        expect(mockSignUp).not.toHaveBeenCalled();
        expect(mockPush).not.toHaveBeenCalled();
        expect(reportError).not.toHaveBeenCalled();
        if (shownVersions) {
          expect(screen.getByRole("checkbox")).not.toBeChecked();
          expect(screen.getByRole("checkbox")).toHaveAttribute("aria-required", "true");
        }
      },
    );

    it.each([
      ["answers with a failure", async () => ({ data: null, error: { code: "unexpected" } })],
      ["cannot be reached", () => Promise.reject(new Error("offline"))],
    ])("creates no account when the check %s", async (_case, answer) => {
      mockCheckShownTerms.mockImplementation(answer);
      submitSignUp("3,2");

      expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.unexpected);
      expect(mockSignUp).not.toHaveBeenCalled();
      expect(mockRefresh).not.toHaveBeenCalled();
      expect(screen.getByRole("checkbox")).toBeChecked();
    });

    it.each([
      ["the session is gone", async () => ({ data: null, error: { code: "auth_required" } }), 1],
      ["the network fails", () => Promise.reject(new TypeError("Failed to fetch")), 1],
      [
        "the server already alerted",
        async () => ({ data: null, error: { code: "unexpected" } }),
        0,
      ],
    ])("lets the person in when the consent is lost because %s", async (_why, answer, alerts) => {
      mockRecordConsent.mockImplementation(answer);
      submitSignUp("3,2");
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
      await waitFor(() => expect(mockInvoke).toHaveBeenCalled());
      const sources = vi.mocked(reportError).mock.calls.map(([, details]) => details?.source);
      expect(sources.filter((source) => source === "sign-up.consent")).toHaveLength(alerts);
    });

    it("leaves the consent to the emailed link when the email must be confirmed first", async () => {
      mockSignUp.mockResolvedValue({
        data: { user: signedIn.data.user, session: null },
        error: null,
      });
      submitSignUp("3,2");
      await waitFor(() => expect(mockPush).toHaveBeenCalled());
      const link = new URL(mockSignUp.mock.calls[0]![0].options.emailRedirectTo);
      expect(Object.fromEntries(link.searchParams)).toEqual({ next: "/portal/team", welcome: "1" });
      expect(mockRecordConsent).not.toHaveBeenCalled();
    });

    it.each([
      ["other terms are published", "3,2", "4,2"],
      ["the terms are published for the first time", null, "3,2"],
    ])(
      "asks again and keeps what was typed when %s while the form is open",
      async (_case, before, after) => {
        const { rerender } = render(<SignUpForm shownVersions={before} />);
        if (before) fireEvent.click(screen.getByRole("checkbox"));
        fillAccount();

        rerender(<SignUpForm shownVersions={after} />);
        expect(screen.getByRole("checkbox")).not.toBeChecked();
        expect(screen.getByLabelText("Email")).toHaveValue("new@example.com");
        expect(screen.getByLabelText("Password")).toHaveValue("Str0ngPass!");
        expect(screen.getByLabelText("Confirm password")).toHaveValue("Str0ngPass!");
        fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
        expect(await screen.findByRole("alert")).toHaveTextContent(/must accept the terms/);
        expect(mockSignUp).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("checkbox"));
        fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
        await waitFor(() => expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith(after));
      },
    );

    it("keeps the box ticked when a refresh brings the same terms", () => {
      const { rerender } = render(<SignUpForm shownVersions="3,2" />);
      fireEvent.click(screen.getByRole("checkbox"));
      rerender(<SignUpForm shownVersions="3,2" />);
      expect(screen.getByRole("checkbox")).toBeChecked();
    });

    it("sends the accepted terms when others are published while the account is being created", async () => {
      const signUp = Promise.withResolvers<typeof signedIn>();
      mockSignUp.mockReturnValue(signUp.promise);
      const { rerender } = render(<SignUpForm shownVersions="3,2" />);
      fireEvent.click(screen.getByRole("checkbox"));
      fillAccount();
      fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
      await waitFor(() => expect(mockSignUp).toHaveBeenCalledOnce());

      rerender(<SignUpForm shownVersions="4,2" />);
      signUp.resolve(signedIn);
      await waitFor(() => expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("3,2"));
    });

    it("says why nothing happens when the person signs up without the box", async () => {
      render(<SignUpForm shownVersions="3,2" />);
      fillAccount();
      fireEvent.click(screen.getByRole("button", { name: "Sign up" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(/must accept the terms/);
      expect(mockCheckShownTerms).not.toHaveBeenCalled();
      expect(mockSignUp).not.toHaveBeenCalled();
    });
  });

  it("asks for no terms before both pages are published", async () => {
    submitSignUp(null);
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(mockRecordConsent).not.toHaveBeenCalled();
  });

  it("shows an error instead of the success page when the email is already registered", async () => {
    mockSignUp.mockResolvedValue({
      data: { user: { id: "decoy", identities: [] }, session: null },
      error: null,
    });

    submitSignUp();

    expect(await screen.findByText(/Unable to create account/)).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("answers a registered email with the same text when Supabase names it", async () => {
    mockSignUp.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError("User already registered", 422, "user_already_exists"),
    });

    submitSignUp();

    expect(await screen.findByText(ERROR_TEXT.sign_up_refused)).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("reports an account that could not be created, without the person's data", async () => {
    const failure = new AuthApiError("Database error saving new user", 500, "unexpected_failure");
    mockSignUp.mockResolvedValue({ data: { user: null, session: null }, error: failure });

    submitSignUp();

    const alert = await screen.findByRole("alert");
    expect(alert).not.toHaveTextContent("Database");
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      failure,
      expect.objectContaining({ source: "sign-up", providerCode: "unexpected_failure" }),
    );
    const context = vi.mocked(reportError).mock.calls[0]?.[1];
    expect(alert).toHaveTextContent(String(context?.reference));
    expect(JSON.stringify(context)).not.toMatch(/new@example|Str0ngPass/);
  });
});
