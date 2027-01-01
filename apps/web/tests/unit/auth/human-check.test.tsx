import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { auth, script, reportError } = vi.hoisted(() => ({
  reportError: vi.fn(),
  auth: {
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resend: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    signInWithOtp: vi.fn(),
    updateUser: vi.fn(),
  },
  script: { answers: "onLoad" },
}));

vi.mock("@repo/db", () => ({ createClient: () => ({ auth }) }));
vi.mock("@/lib/observability", () => ({ reportError }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/auth/server-actions", () => ({
  checkShownTerms: async () => ({ data: null, error: null }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/script", async () => {
  const { useEffect } = await import("react");
  return {
    default: function Script(props: Record<string, () => void>) {
      // oxlint-disable-next-line react/exhaustive-deps -- a script loads once
      useEffect(() => props[script.answers]!(), []);
      return null;
    },
  };
});

import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { LoginForm } from "@/components/auth/login-form";
import { MagicLinkForm } from "@/components/auth/magic-link-form";
import { SignUpCodeStep } from "@/components/auth/sign-up-code-step";
import { SignUpForm } from "@/components/auth/sign-up-form";

type Options = Parameters<NonNullable<Window["turnstile"]>["render"]>[1];

const NOT_HUMAN =
  "We could not check that you are human. Try again. If it keeps failing, reload the page.";
const PASSWORD = "Password123!";
const error = new AuthApiError("raw", 400, "captcha_failed");
const REFUSED = { data: { user: null, session: null }, error };

const renderWidget = vi.fn<(box: HTMLElement, options: Options) => string>();
const widget = () => renderWidget.mock.lastCall![1];
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

function logIn() {
  const page = render(<LoginForm supportEmail="help@example.test" shownVersions={null} />);
  type("Email", "maria@example.test");
  type("Password", PASSWORD);
  press("Login");
  return page;
}

function signUp() {
  render(<SignUpForm shownVersions={null} />);
  type("Email", "maria@example.test");
  type("Password", PASSWORD);
  type("Confirm password", PASSWORD);
  press("Sign up");
}

function resetPassword() {
  render(<ForgotPasswordForm />);
  type("Email", "maria@example.test");
  press("Send reset email");
}

function askForMagicLink() {
  render(<MagicLinkForm onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />);
  type("Email", "maria@example.test");
  press("Send magic link");
}

function changePassword() {
  render(<ChangePasswordDialog email="maria@example.test" onClose={vi.fn()} />);
  type("Current password", "OldPassw0rd");
  type("New password", PASSWORD);
  type("Confirm new password", PASSWORD);
  press("Update password");
}

function changeEmail() {
  render(<ChangeEmailDialog currentEmail="maria@example.test" onClose={vi.fn()} />);
  type("Current password", "OldPassw0rd");
  type("New email address", "new@example.test");
  press("Change email");
}

function resendCode() {
  vi.useFakeTimers();
  render(
    <SignUpCodeStep
      email="maria@example.test"
      password={PASSWORD}
      onEmailProved={vi.fn()}
      onFinished={vi.fn()}
      onSessionLost={vi.fn()}
      onChangeEmail={vi.fn()}
    />,
  );
  act(() => vi.advanceTimersByTime(60_000));
  vi.useRealTimers();
  press("Send a new code");
}

async function resendMagicLink() {
  vi.useFakeTimers();
  auth.signInWithOtp.mockResolvedValueOnce({ data: REFUSED.data, error: null });
  askForMagicLink();
  await act(async () => widget().callback("first"));
  act(() => vi.advanceTimersByTime(60_000));
  vi.useRealTimers();
  auth.signInWithOtp.mockClear();
  press("Send a new link");
}

const tokenIn = (value: unknown) => (value as { captchaToken?: string }).captchaToken;
const tokenInOptions = ([credentials]: unknown[]) =>
  tokenIn((credentials as { options: unknown }).options);
const tokenAfterEmail = ([, options]: unknown[]) => tokenIn(options);
const passwordProof = () => tokenInOptions(auth.signInWithPassword.mock.lastCall!);

beforeEach(() => {
  vi.clearAllMocks();
  script.answers = "onLoad";
  renderWidget.mockReturnValue("widget");
  window.turnstile = { render: renderWidget, remove: vi.fn() };
  for (const call of Object.values(auth)) call.mockResolvedValue(REFUSED);
  auth.resetPasswordForEmail.mockResolvedValue({ data: null, error });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  delete window.turnstile;
});

describe("with a Turnstile site key", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key"));

  it.each([
    ["login", logIn, auth.signInWithPassword, tokenInOptions],
    ["sign-up", signUp, auth.signUp, tokenInOptions],
    ["a new sign-up code", resendCode, auth.resend, tokenInOptions],
    ["password reset", resetPassword, auth.resetPasswordForEmail, tokenAfterEmail],
    ["magic link", askForMagicLink, auth.signInWithOtp, tokenInOptions],
    ["a new magic link", resendMagicLink, auth.signInWithOtp, tokenInOptions],
    ["change password", changePassword, auth.signInWithPassword, tokenInOptions],
    ["change email", changeEmail, auth.signInWithPassword, tokenInOptions],
  ])(
    "%s waits for the proof, sends it and says when it is refused",
    async (_name, submit, call, tokenOf) => {
      await submit();
      await waitFor(() => expect(screen.getByTestId("human-check")).toBeInTheDocument());
      expect(call).not.toHaveBeenCalled();

      await act(async () => widget().callback("proof-1"));

      await waitFor(() => expect(call).toHaveBeenCalledTimes(1));
      expect(tokenOf(call.mock.lastCall!)).toBe("proof-1");
      expect(await screen.findByText(NOT_HUMAN)).toBeInTheDocument();
    },
  );

  it("asks for a new proof after each try, because each one works once", async () => {
    logIn();
    await act(async () => widget().callback("proof-1"));
    await screen.findByText(NOT_HUMAN);
    expect(renderWidget).toHaveBeenCalledTimes(2);

    type("Password", PASSWORD);
    press("Login");
    await act(async () => widget().callback("proof-2"));
    await waitFor(() => expect(auth.signInWithPassword).toHaveBeenCalledTimes(2));
    expect(passwordProof()).toBe("proof-2");
  });

  it("never sends a proof that expired", async () => {
    render(<LoginForm supportEmail="help@example.test" shownVersions={null} />);
    act(() => widget().callback("old"));
    act(() => widget()["expired-callback"]());
    type("Email", "maria@example.test");
    type("Password", PASSWORD);
    await act(async () => press("Login"));
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    await act(async () => widget().callback("fresh"));
    await waitFor(() => expect(passwordProof()).toBe("fresh"));
  });

  it("stops waiting for a widget that never answers, and the next try works", async () => {
    vi.useFakeTimers();
    logIn();
    await act(async () => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText(NOT_HUMAN)).toBeInTheDocument();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();

    press("Login");
    await act(async () => widget().callback("late"));
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(passwordProof()).toBe("late");
  });

  it("drops the wait of a form the person left, without reporting a failure", async () => {
    vi.useFakeTimers();
    const { unmount } = logIn();
    await act(async () => vi.advanceTimersByTimeAsync(0));
    const { callback } = widget();
    unmount();
    await act(async () => {
      callback("late");
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });

  it.each([
    ["the first form", "onError"],
    ["a later form, where Next still calls onLoad", "onLoad"],
  ])("says so at once when the script is blocked, in %s", async (_form, answer) => {
    script.answers = answer;
    delete window.turnstile;
    logIn();
    expect(await screen.findByText(NOT_HUMAN)).toBeInTheDocument();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("starts over with a new widget after a failure, and reports the code of Cloudflare", async () => {
    logIn();
    await act(async () => widget()["error-callback"]("110200"));
    expect(await screen.findByText(NOT_HUMAN)).toBeInTheDocument();
    expect(renderWidget).toHaveBeenCalledTimes(2);
    expect(String(reportError.mock.lastCall![0])).toContain("110200");

    await act(async () => press("Login"));
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    await act(async () => widget().callback("proof-2"));
    await waitFor(() => expect(passwordProof()).toBe("proof-2"));
  });

  it("tells a screen reader when the person has to act", () => {
    render(<LoginForm supportEmail="help@example.test" shownVersions={null} />);
    act(() => widget()["before-interactive-callback"]());
    expect(screen.getByText("Confirm that you are human to continue.")).toBeInTheDocument();
  });
});

it("asks for nothing without a site key", async () => {
  logIn();
  await waitFor(() => expect(auth.signInWithPassword).toHaveBeenCalledTimes(1));
  expect(screen.queryByTestId("human-check")).not.toBeInTheDocument();
});
