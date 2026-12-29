import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const { mockResetPasswordForEmail, address } = vi.hoisted(() => ({
  mockResetPasswordForEmail: vi.fn(),
  address: { search: "" },
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { resetPasswordForEmail: mockResetPasswordForEmail } }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(address.search),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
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
  beforeEach(() => {
    vi.clearAllMocks();
    address.search = "";
  });

  it("shows the same screen whether or not Supabase rejects the email", async () => {
    mockResetPasswordForEmail.mockResolvedValueOnce({ error: null });
    const accepted = await screenAfterRequesting("someone@example.test");

    mockResetPasswordForEmail.mockResolvedValueOnce({
      error: new AuthApiError("User not found", 404, "user_not_found"),
    });
    const rejected = await screenAfterRequesting("someone@example.test");

    expect(rejected).toBe(accepted);
  });

  it("announces the same conditional text that it shows, and promises nothing else", async () => {
    mockResetPasswordForEmail.mockResolvedValueOnce({ error: null });
    render(<ForgotPasswordForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "someone@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset email" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      /^If someone@example.test is associated with an account/,
    );
    expect(screen.queryByText("Password reset email sent.")).not.toBeInTheDocument();
    expect(mockResetPasswordForEmail).toHaveBeenCalledExactlyOnceWith("someone@example.test", {
      captchaToken: undefined,
    });
  });

  it("keeps the page asked for on the way back to the login, before and after the email", async () => {
    address.search = "return-url=/portal/team";
    mockResetPasswordForEmail.mockResolvedValueOnce({ error: null });
    render(<ForgotPasswordForm />);
    const back = "/login?return-url=%2Fportal%2Fteam";
    expect(screen.getByRole("link", { name: "Login" })).toHaveAttribute("href", back);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maria@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset email" }));
    expect(await screen.findByRole("link", { name: "Back to login" })).toHaveAttribute(
      "href",
      back,
    );
  });

  it("never puts the typed email in the address of the login page", () => {
    render(<ForgotPasswordForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maria@example.test" } });
    expect(screen.getByRole("link", { name: "Login" })).toHaveAttribute("href", "/login");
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
      const text = await screenAfterRequesting("someone@example.test");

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
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "someone@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset email" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.queryByText(/is associated with an account/)).not.toBeInTheDocument();
  });
});
