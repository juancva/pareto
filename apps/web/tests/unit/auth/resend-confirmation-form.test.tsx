import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { mockResend } = vi.hoisted(() => ({ mockResend: vi.fn() }));

vi.mock("@repo/db", () => ({ createClient: () => ({ auth: { resend: mockResend } }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => children,
}));

import AuthErrorPage from "@/app/(auth)/error/page";
import SignUpSuccessPage from "@/app/(auth)/sign-up-success/page";
import { logBrowserFailure } from "@/lib/errors/log-browser-failure";

const BUTTON = "Send a new link";

async function openError(reason: string) {
  const view = await act(async () =>
    render(
      <Suspense>
        <AuthErrorPage searchParams={Promise.resolve({ reason })} />
      </Suspense>,
    ),
  );
  return view;
}

function requestLinkFor(email: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: BUTTON }));
}

beforeEach(() => vi.clearAllMocks());

describe("asking for a new confirmation link", () => {
  it("sends it from the page of an expired confirmation, through /callback", async () => {
    mockResend.mockResolvedValue({ error: null });
    await openError("confirmation-expired");
    expect(screen.getByRole("alert")).toHaveTextContent("has expired");
    requestLinkFor("maria@example.com");

    expect(await screen.findByText(/new link is on its way/)).toBeInTheDocument();
    expect(mockResend).toHaveBeenCalledExactlyOnceWith({
      type: "signup",
      email: "maria@example.com",
      options: {
        emailRedirectTo: expect.stringMatching(/^https:\/\/app\.example\.com\/callback\?/),
      },
    });
    expect(screen.getByRole("button", { name: /Send again in \d+s/ })).toBeDisabled();
  });

  it("answers the same when Supabase refuses the email, and logs the refusal", async () => {
    mockResend.mockResolvedValueOnce({ error: null });
    const first = await openError("confirmation-expired");
    requestLinkFor("maria@example.com");
    await screen.findByText(/new link is on its way/);
    const accepted = first.container.textContent;
    first.unmount();

    mockResend.mockResolvedValueOnce({
      error: new AuthApiError("raw", 429, "over_email_send_rate_limit"),
    });
    const second = await openError("confirmation-expired");
    requestLinkFor("maria@example.com");
    await screen.findByText(/new link is on its way/);

    expect(second.container.textContent).toBe(accepted);
    expect(logBrowserFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "resend-confirmation",
        providerCode: "over_email_send_rate_limit",
      }),
    );
  });

  it("is offered after signing up, and checks the email first", async () => {
    render(<SignUpSuccessPage />);
    requestLinkFor("maria");
    expect(await screen.findByText("Please enter a valid email")).toBeInTheDocument();
    expect(mockResend).not.toHaveBeenCalled();
  });

  it("is not offered for a failure that is not a confirmation", async () => {
    await openError("otp-failed");
    expect(screen.queryByRole("button", { name: BUTTON })).not.toBeInTheDocument();
  });
});
