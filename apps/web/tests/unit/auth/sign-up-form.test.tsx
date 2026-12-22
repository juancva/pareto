import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

type AuthListener = (event: string, session: { user: { id: string } } | null) => void;

const { mockTriggerWelcomeEmail, mockSignUp, mockPush, mockLogAuthEvent, auth } = vi.hoisted(
  () => ({
    mockTriggerWelcomeEmail: vi.fn(),
    mockSignUp: vi.fn(),
    mockPush: vi.fn(),
    mockLogAuthEvent: vi.fn(),
    auth: { listener: null as AuthListener | null },
  }),
);

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: {
      signUp: mockSignUp,
      onAuthStateChange: (listener: AuthListener) => {
        auth.listener = listener;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  }),
}));
vi.mock("@repo/utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  triggerWelcomeEmail: mockTriggerWelcomeEmail,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams("return-url=/portal/team"),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/auth/server-actions", () => ({
  logAuthEvent: mockLogAuthEvent,
  recordConsent: vi.fn(),
}));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { AuthApiError } from "@supabase/supabase-js";
import { ERROR_TEXT } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { SignUpForm } from "@/components/auth/sign-up-form";

function submitSignUp() {
  render(<SignUpForm />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Str0ngPass!" } });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "Str0ngPass!" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
}

describe("SignUpForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLogAuthEvent.mockResolvedValue({});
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

  it("hands the new session to the configured origin only", async () => {
    mockTriggerWelcomeEmail.mockResolvedValue({ ok: true });
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: "new-user", identities: [{ id: "identity" }] },
        session: { access_token: "jwt" },
      },
      error: null,
    });

    submitSignUp();

    await waitFor(() =>
      expect(mockTriggerWelcomeEmail).toHaveBeenCalledExactlyOnceWith(
        "jwt",
        "https://app.example.com",
      ),
    );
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

  it("completes the sign-up only for its own user, not for one who signs in on another tab", async () => {
    submitSignUp();
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith("/sign-up-success?return-url=%2Fportal%2Fteam"),
    );

    act(() => auth.listener?.("SIGNED_IN", { user: { id: "someone-else" } }));
    expect(mockLogAuthEvent).not.toHaveBeenCalled();

    act(() => auth.listener?.("SIGNED_IN", { user: { id: "new-user" } }));
    expect(mockLogAuthEvent).toHaveBeenCalledExactlyOnceWith("signup");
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
    const [, context] = vi.mocked(reportError).mock.calls[0];
    expect(alert).toHaveTextContent(String(context?.reference));
    expect(JSON.stringify(context)).not.toMatch(/new@example|Str0ngPass/);
  });

  it("reports a welcome email that was not sent, and still lets the person in", async () => {
    mockTriggerWelcomeEmail.mockResolvedValue({ ok: false });
    mockSignUp.mockResolvedValue({
      data: { user: { id: "new-user", identities: [{}] }, session: { access_token: "jwt" } },
      error: null,
    });

    submitSignUp();

    await waitFor(() =>
      expect(reportError).toHaveBeenCalledExactlyOnceWith(
        expect.any(Error),
        expect.objectContaining({ source: "sign-up.welcome-email" }),
      ),
    );
    expect(mockPush).toHaveBeenCalledWith("/portal/team");
  });
});
