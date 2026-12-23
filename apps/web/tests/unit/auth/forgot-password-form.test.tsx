import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const { mockResetPasswordForEmail } = vi.hoisted(() => ({ mockResetPasswordForEmail: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { resetPasswordForEmail: mockResetPasswordForEmail } }),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));

import { reportError } from "@/lib/observability";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

async function screenAfterRequesting(email: string) {
  const { container, unmount } = render(<ForgotPasswordForm />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send reset email" }));
  await screen.findByText(/is associated with an account/);
  const text = container.textContent;
  unmount();
  return text;
}

describe("ForgotPasswordForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the same screen whether or not Supabase rejects the email", async () => {
    mockResetPasswordForEmail.mockResolvedValueOnce({ error: null });
    const accepted = await screenAfterRequesting("someone@example.com");

    mockResetPasswordForEmail.mockResolvedValueOnce({
      error: new AuthApiError("User not found", 404, "user_not_found"),
    });
    const rejected = await screenAfterRequesting("someone@example.com");

    expect(rejected).toBe(accepted);
  });

  it("takes the email out of the address once it is in the form", () => {
    window.history.replaceState(null, "", "/forgot-password?email=maria%40example.com&other=1");
    render(<ForgotPasswordForm />);
    expect(screen.getByLabelText("Email")).toHaveValue("maria@example.com");
    expect(window.location.search).toBe("?other=1");
  });

  it.each([
    ["over_email_send_rate_limit", 429],
    ["user_banned", 403],
    ["unexpected_failure", 500],
  ])(
    "logs %s, and keeps the neutral text because it depends on the account",
    async (code, status) => {
      mockResetPasswordForEmail.mockResolvedValueOnce({
        error: new AuthApiError("raw", status, code),
      });
      const text = await screenAfterRequesting("someone@example.com");

      expect(text).not.toContain("raw");
      expect(reportError).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ source: "forgot-password", providerCode: code }),
      );
      expect(JSON.stringify(vi.mocked(reportError).mock.calls)).not.toContain("someone@");
    },
  );

  it.each([
    ["the limit of requests", new AuthApiError("raw", 429, "over_request_rate_limit"), /too many/i],
    ["a lost connection", new AuthRetryableFetchError("raw", 0), /network error/i],
  ])("says %s, which is the same for every email", async (_what, error, text) => {
    mockResetPasswordForEmail.mockResolvedValueOnce({ error });
    render(<ForgotPasswordForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "someone@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset email" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.queryByText(/is associated with an account/)).not.toBeInTheDocument();
  });
});
