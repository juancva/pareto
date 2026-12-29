import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const { mockSignInWithOtp } = vi.hoisted(() => ({ mockSignInWithOtp: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { signInWithOtp: mockSignInWithOtp } }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));

import { reportError } from "@/lib/observability";
import { MagicLinkForm } from "@/components/auth/magic-link-form";

async function screenAfterRequesting(email: string) {
  const { container, unmount } = render(
    <MagicLinkForm onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send magic link" }));
  await screen.findByText(/is associated with an account/);
  const text = container.textContent;
  unmount();
  return text;
}

describe("MagicLinkForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["returns", () => mockSignInWithOtp.mockResolvedValueOnce({ error: unknownUser() })],
    ["throws", () => mockSignInWithOtp.mockRejectedValueOnce(unknownUser())],
  ])("shows the same screen when Supabase %s an unknown-user error", async (_how, reject) => {
    mockSignInWithOtp.mockResolvedValueOnce({ error: null });
    const accepted = await screenAfterRequesting("someone@example.test");

    reject();
    const rejected = await screenAfterRequesting("someone@example.test");

    expect(rejected).toBe(accepted);
  });

  it("announces the same conditional text that it shows, and promises nothing else", async () => {
    mockSignInWithOtp.mockResolvedValueOnce({ error: null });
    render(<MagicLinkForm onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "someone@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send magic link" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      /^If someone@example.test is associated with an account/,
    );
    expect(screen.queryByText(/Magic link sent/)).not.toBeInTheDocument();
  });

  it.each([
    ["over_email_send_rate_limit", 429],
    ["user_banned", 403],
    ["unexpected_failure", 500],
  ])(
    "logs %s, and keeps the neutral text because it depends on the account",
    async (code, status) => {
      mockSignInWithOtp.mockResolvedValueOnce({ error: new AuthApiError("raw", status, code) });
      const text = await screenAfterRequesting("someone@example.test");

      expect(text).not.toContain("raw");
      expect(reportError).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ source: "magic-link", providerCode: code }),
      );
      expect(JSON.stringify(vi.mocked(reportError).mock.calls)).not.toContain("someone@");
    },
  );

  it.each([
    ["the limit of requests", new AuthApiError("raw", 429, "over_request_rate_limit"), /too many/i],
    ["a lost connection", new AuthRetryableFetchError("raw", 0), /network error/i],
  ])("says %s, which is the same for every email", async (_what, error, text) => {
    mockSignInWithOtp.mockResolvedValueOnce({ error });
    render(<MagicLinkForm onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "someone@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send magic link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.queryByText(/is associated with an account/)).not.toBeInTheDocument();
  });

  it("logs a failed resend, and does not show what depends on the account", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockSignInWithOtp
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: new AuthApiError("raw", 429, "over_email_send_rate_limit") });
    render(<MagicLinkForm onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send magic link" }));
    await screen.findByRole("button", { name: /resend in/i });
    for (let second = 0; second < 60; second++) await act(() => vi.advanceTimersByTimeAsync(1000));

    fireEvent.click(screen.getByRole("button", { name: "Resend magic link" }));

    await screen.findByRole("button", { name: /resend in/i });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Requested again. If more than one link arrives, only the latest one works.",
    );
    expect(reportError).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});

function unknownUser() {
  return new AuthApiError("Signups not allowed for otp", 422, "otp_disabled");
}
