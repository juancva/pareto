import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { mockResetPasswordForEmail } = vi.hoisted(() => ({ mockResetPasswordForEmail: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { resetPasswordForEmail: mockResetPasswordForEmail } }),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/auth/server-actions", () => ({ logAuthEvent: vi.fn().mockResolvedValue({}) }));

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
});
