import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { mockSignInWithOtp } = vi.hoisted(() => ({ mockSignInWithOtp: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => ({ auth: { signInWithOtp: mockSignInWithOtp } }),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/auth/server-actions", () => ({ logAuthEvent: vi.fn().mockResolvedValue({}) }));

import { MagicLinkForm } from "@/components/auth/magic-link-form";

async function screenAfterRequesting(email: string) {
  const { container, unmount } = render(<MagicLinkForm onSwitchToPassword={vi.fn()} />);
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
    const accepted = await screenAfterRequesting("someone@example.com");

    reject();
    const rejected = await screenAfterRequesting("someone@example.com");

    expect(rejected).toBe(accepted);
  });
});

function unknownUser() {
  return new AuthApiError("Signups not allowed for otp", 422, "otp_disabled");
}
