import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { mockResend, address } = vi.hoisted(() => ({
  mockResend: vi.fn(),
  address: { search: "" },
}));

vi.mock("@repo/db", () => ({ createClient: () => ({ auth: { resend: mockResend } }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/legal/get-legal-page", () => ({
  getLegalPage: async () => ({ version: 1 }),
  readLegalPage: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => children,
}));

import AuthErrorPage from "@/app/(auth)/error/page";
import SignUpSuccessPage from "@/app/(auth)/sign-up-success/page";
import { reportError } from "@/lib/observability";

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

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

function sentLink(): URL {
  return new URL(mockResend.mock.calls[0]![0].options.emailRedirectTo);
}

beforeEach(() => {
  vi.clearAllMocks();
  address.search = "";
});

it("tells a new person that sign-up is closed", async () => {
  await openError("signup_disabled");
  expect(screen.getByRole("alert")).toHaveTextContent("New accounts are closed");
});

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
    expect(reportError).toHaveBeenCalledWith(
      expect.anything(),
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

  it.each([
    ["an expired confirmation", () => openError("confirmation-expired")],
    ["a finished sign-up", async () => render(<SignUpSuccessPage />)],
  ])("asks for no terms after %s, because /confirm asks for them", async (_case, open) => {
    mockResend.mockResolvedValue({ error: null });
    await open();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /terms/i })).not.toBeInTheDocument();
    requestLinkFor("maria@example.com");
    await screen.findByText(/new link is on its way/);
    expect(mockResend).toHaveBeenCalledOnce();
  });

  it("keeps the page asked for on the way back to login", () => {
    address.search = "return-url=%2Finvitation%3Ftoken%3Dabc";
    render(<SignUpSuccessPage />);
    expect(screen.getByRole("link", { name: "Continue to login" })).toHaveAttribute(
      "href",
      "/login?return-url=%2Finvitation%3Ftoken%3Dabc",
    );
  });

  it.each([
    ["return-url=/portal/team", "/portal/team"],
    ["return-url=https://evil.com", "/portal"],
  ])("with %s, the new link leads to %s", async (search, destination) => {
    address.search = search;
    mockResend.mockResolvedValue({ error: null });
    render(<SignUpSuccessPage />);
    requestLinkFor("maria@example.com");
    await screen.findByText(/new link is on its way/);
    expect(sentLink().searchParams.get("next")).toBe(destination);
  });

  it("is not offered for a failure that is not a confirmation", async () => {
    await openError("otp-failed");
    expect(screen.queryByRole("button", { name: BUTTON })).not.toBeInTheDocument();
  });
});
