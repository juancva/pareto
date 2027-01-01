import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { mockSignInWithOtp } = vi.hoisted(() => ({ mockSignInWithOtp: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { signInWithOtp: mockSignInWithOtp } }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));

import { reportError } from "@/lib/observability";
import { MagicLinkForm } from "@/components/auth/magic-link-form";

async function screenAfterRequesting() {
  const { container, unmount } = render(
    <MagicLinkForm onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />,
  );
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "someone@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Send magic link" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    /^If someone@example.test is associated with an account/,
  );
  const text = container.textContent;
  unmount();
  return text;
}

describe("MagicLinkForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["returns", () => mockSignInWithOtp.mockResolvedValueOnce({ error: unknownUser() })],
    ["throws", () => mockSignInWithOtp.mockRejectedValueOnce(unknownUser())],
  ])(
    "creates no account and shows the same screen when Supabase %s an unknown-user error",
    async (_how, reject) => {
      mockSignInWithOtp.mockResolvedValueOnce({ error: null });
      const accepted = await screenAfterRequesting();

      reject();
      const rejected = await screenAfterRequesting();

      expect(rejected).toBe(accepted);
      const createsNoAccount = expect.objectContaining({ shouldCreateUser: false });
      expect(mockSignInWithOtp).toHaveBeenLastCalledWith(
        expect.objectContaining({ options: createsNoAccount }),
      );
    },
  );

  it("logs a failed resend, and does not show what depends on the account", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockSignInWithOtp
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: new AuthApiError("raw", 429, "over_email_send_rate_limit") });
    render(<MagicLinkForm onEmailChange={vi.fn()} onSwitchToPassword={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send magic link" }));
    await screen.findByText(/^Send a new link in/);
    await act(() => vi.advanceTimersByTimeAsync(60_000));

    fireEvent.click(screen.getByRole("button", { name: "Send a new link" }));

    await screen.findByText(/^Send a new link in/);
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
